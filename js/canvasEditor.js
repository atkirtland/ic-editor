/**
 * @fileoverview Simple canvas-based node editor for interaction nets.
 * Renders triangles (δ, γ) and circles (ε) with ports for connections.
 */

import { 
  createEraserAgent, 
  createDuplicatorAgent, 
  createConstructorAgent, 
  connect, 
  interact 
} from './dataModel.js';

export class CanvasEditor {
  constructor(container) {
    this.container = container;
    this.canvas = null;
    this.ctx = null;
    this.nodes = [];
    this.connections = [];
    this.selectedPort = null;
    this.tempConnection = null;
    this.isDragging = false;
    this.dragNode = null;
    this.dragOffset = { x: 0, y: 0 };
    this.isPanning = false;
    this.panStart = { x: 0, y: 0 };
    this.panOffset = { x: 0, y: 0 };
    this.hoveredConnection = null;
    
    // Physics simulation
    this.physicsEnabled = true;
    this.physicsForce = 0.1;
    this.minDistance = 80;
    this.damping = 0.95;
    
    // Data model state
    this.net = {}; // The underlying interaction net
    
    // Node dimensions
    this.nodeSize = 60;
    this.portSize = 8;
    this.portSpacing = 20;
  }

  initialize() {
    // Create canvas
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.container.clientWidth;
    this.canvas.height = this.container.clientHeight;
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.cursor = 'grab';
    this.canvas.style.display = 'block';
    
    this.ctx = this.canvas.getContext('2d');
    this.container.appendChild(this.canvas);
    
    // Add event listeners
    this.setupEventListeners();
    
    // Start render loop
    this.render();
  }

  setupEventListeners() {
    this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
    this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
    this.canvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
    this.canvas.addEventListener('dblclick', this.handleDoubleClick.bind(this));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    
    // Handle window resize
    window.addEventListener('resize', () => {
      this.canvas.width = this.container.clientWidth;
      this.canvas.height = this.container.clientHeight;
    });
  }

  handleMouseDown(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Handle right-click for connection deletion, node deletion, and panning
    if (e.button === 2) { // Right mouse button
      // Check if clicking on a connection (edge) to delete it
      const connection = this.getConnectionAt(x, y);
      if (connection) {
        // Delete the connection
        this.deleteConnection(connection);
        return;
      }
      
      // Check if clicking on a node to delete it
      const node = this.getNodeAt(x, y);
      if (node) {
        // Delete the node
        this.deleteNode(node);
        return;
      }
      
      // Otherwise start panning
      this.isPanning = true;
      this.panStart = { x, y };
      this.canvas.style.cursor = 'grabbing';
      return;
    }
    
    // Handle left-click for node/port interactions
    if (e.button === 0) { // Left mouse button
      // Check if clicking on an active pair (principal connection)
      const connection = this.getConnectionAt(x, y);
      if (connection && this.isPrincipalConnection(connection)) {
        this.interactWithPair(connection);
        return;
      }
      
      // Check if clicking on a port
      const port = this.getPortAt(x, y);
      if (port) {
        if (this.selectedPort) {
          // Create connection
          this.createConnection(this.selectedPort, port);
          this.selectedPort = null;
        } else {
          // Select port
          this.selectedPort = port;
        }
        return;
      }
      
      // Check if clicking on a node
      const node = this.getNodeAt(x, y);
      if (node) {
        this.isDragging = true;
        this.dragNode = node;
        this.dragOffset = {
          x: x - node.x,
          y: y - node.y
        };
        this.canvas.style.cursor = 'grabbing';
        return;
      }
      
      // Clear selection if clicking on empty space
      this.selectedPort = null;
    }
  }

  handleMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    if (this.isPanning) {
      // Update pan offset
      this.panOffset.x += x - this.panStart.x;
      this.panOffset.y += y - this.panStart.y;
      this.panStart = { x, y };
    } else if (this.isDragging && this.dragNode) {
      this.dragNode.x = x - this.dragOffset.x;
      this.dragNode.y = y - this.dragOffset.y;
    } else if (this.selectedPort) {
      this.tempConnection = { x, y };
    }
    
    // Update hovered connection
    this.hoveredConnection = this.getConnectionAt(x, y);
    
    // Update cursor
    if (this.isPanning) {
      this.canvas.style.cursor = 'grabbing';
    } else if (this.hoveredConnection) {
      this.canvas.style.cursor = 'pointer';
    } else if (this.getPortAt(x, y)) {
      this.canvas.style.cursor = 'pointer';
    } else if (this.getNodeAt(x, y)) {
      this.canvas.style.cursor = 'grab';
    } else {
      this.canvas.style.cursor = 'default';
    }
  }

  handleMouseUp(e) {
    this.isDragging = false;
    this.dragNode = null;
    this.isPanning = false;
    this.canvas.style.cursor = 'grab';
  }

  handleDoubleClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Check if double-clicking on a triangle node to rotate it
    const node = this.getNodeAt(x, y);
    if (node && node.type === 'triangle') {
      // Toggle triangle orientation
      node.orientation = node.orientation === 'down' ? 'up' : 'down';
    }
  }

  getNodeAt(x, y) {
    // Adjust coordinates for pan offset
    const adjustedX = x - this.panOffset.x;
    const adjustedY = y - this.panOffset.y;
    
    for (let node of this.nodes) {
      if (node.type === 'triangle') {
        // Check if point is inside triangle
        if (this.pointInTriangle(adjustedX, adjustedY, node)) {
          return node;
        }
      } else if (node.type === 'circle') {
        // Check if point is inside circle
        const dx = adjustedX - node.x;
        const dy = adjustedY - node.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance <= this.nodeSize / 2) {
          return node;
        }
      }
    }
    return null;
  }

  getPortAt(x, y) {
    // Adjust coordinates for pan offset
    const adjustedX = x - this.panOffset.x;
    const adjustedY = y - this.panOffset.y;
    
    for (let node of this.nodes) {
      const ports = this.getNodePorts(node);
      for (let port of ports) {
        const dx = adjustedX - port.x;
        const dy = adjustedY - port.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance <= this.portSize / 2) {
          return { node, port };
        }
      }
    }
    return null;
  }

  pointInTriangle(x, y, node) {
    // Triangle vertices (pointing down)
    const x1 = node.x;
    const y1 = node.y - this.nodeSize / 2;
    const x2 = node.x - this.nodeSize / 2;
    const y2 = node.y + this.nodeSize / 2;
    const x3 = node.x + this.nodeSize / 2;
    const y3 = node.y + this.nodeSize / 2;
    
    const denom = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
    const a = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / denom;
    const b = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / denom;
    const c = 1 - a - b;
    
    return a >= 0 && b >= 0 && c >= 0;
  }

  getNodePorts(node) {
    const ports = [];
    
    if (node.type === 'triangle') {
      if (node.orientation === 'up') {
        // Flipped triangle: 1 bottom port (principal), 2 top ports (auxiliary)
        ports.push({
          x: node.x,
          y: node.y + this.nodeSize / 2 + this.portSize,
          type: 'top' // Still called 'top' for consistency with data model
        });
        ports.push({
          x: node.x - this.portSpacing,
          y: node.y - this.nodeSize / 2 - this.portSize,
          type: 'bottom-left'
        });
        ports.push({
          x: node.x + this.portSpacing,
          y: node.y - this.nodeSize / 2 - this.portSize,
          type: 'bottom-right'
        });
      } else {
        // Normal triangle (down): 1 top port (principal), 2 bottom ports (auxiliary)
        ports.push({
          x: node.x,
          y: node.y - this.nodeSize / 2 - this.portSize,
          type: 'top'
        });
        ports.push({
          x: node.x - this.portSpacing,
          y: node.y + this.nodeSize / 2 + this.portSize,
          type: 'bottom-left'
        });
        ports.push({
          x: node.x + this.portSpacing,
          y: node.y + this.nodeSize / 2 + this.portSize,
          type: 'bottom-right'
        });
      }
    } else if (node.type === 'circle') {
      // 1 top port
      ports.push({
        x: node.x,
        y: node.y - this.nodeSize / 2 - this.portSize,
        type: 'top'
      });
    }
    
    return ports;
  }

  getPortIndex(portType) {
    // Convert visual port type to data model port index
    switch (portType) {
      case 'top': return 0;
      case 'bottom-left': return 1;
      case 'bottom-right': return 2;
      default: return 0;
    }
  }

  createConnection(port1, port2) {
    // Allow connections between ports on the same node
    // Don't allow connecting a port to itself
    if (port1.node === port2.node && port1.port.type === port2.port.type) return;
    
    // Check if connection already exists
    const exists = this.connections.some(conn => 
      (conn.from.node === port1.node && conn.from.port === port1.port.type &&
       conn.to.node === port2.node && conn.to.port === port2.port.type) ||
      (conn.from.node === port2.node && conn.from.port === port2.port.type &&
       conn.to.node === port1.node && conn.to.port === port1.port.type)
    );
    
    if (!exists) {
      // Convert port types to port indices for data model
      const port1Index = this.getPortIndex(port1.port.type);
      const port2Index = this.getPortIndex(port2.port.type);
      
      console.log('Creating connection in data model:', port1.node.label, port1.port.type, '↔', port2.node.label, port2.port.type);
      console.log('Port indices:', port1Index, '↔', port2Index);
      
      // Connect in data model
      connect(this.net, port1.node.id, port1Index, port2.node.id, port2Index);
      
      console.log('Connection created. Net state:', Object.keys(this.net).map(id => `${id}:${this.net[id].type}`));
      
      // Add to visual connections
      this.connections.push({
        from: { node: port1.node, port: port1.port.type },
        to: { node: port2.node, port: port2.port.type }
      });
    }
  }

  getConnectionAt(x, y) {
    // Adjust coordinates for pan offset
    const adjustedX = x - this.panOffset.x;
    const adjustedY = y - this.panOffset.y;
    
    for (let i = this.connections.length - 1; i >= 0; i--) {
      const conn = this.connections[i];
      const fromPort = this.getConnectionPort(conn.from);
      const toPort = this.getConnectionPort(conn.to);
      
      if (fromPort && toPort) {
        // Check if point is near the line
        if (this.pointNearLine(adjustedX, adjustedY, fromPort.x, fromPort.y, toPort.x, toPort.y)) {
          return conn;
        }
      }
    }
    return null;
  }

  pointNearLine(px, py, x1, y1, x2, y2, threshold = 8) {
    // Calculate distance from point to line segment
    const A = px - x1;
    const B = py - y1;
    const C = x2 - x1;
    const D = y2 - y1;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    
    if (lenSq === 0) {
      // Line segment is actually a point
      return Math.sqrt(A * A + B * B) <= threshold;
    }
    
    let param = dot / lenSq;
    
    let xx, yy;
    if (param < 0) {
      xx = x1;
      yy = y1;
    } else if (param > 1) {
      xx = x2;
      yy = y2;
    } else {
      xx = x1 + param * C;
      yy = y1 + param * D;
    }

    const dx = px - xx;
    const dy = py - yy;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    return distance <= threshold;
  }

  deleteConnection(connection) {
    const index = this.connections.indexOf(connection);
    if (index > -1) {
      // Remove from data model
      const fromNode = connection.from.node;
      const toNode = connection.to.node;
      const fromPortIndex = this.getPortIndex(connection.from.port);
      const toPortIndex = this.getPortIndex(connection.to.port);
      
      // Disconnect in data model
      if (this.net[fromNode.id] && this.net[toNode.id]) {
        this.net[fromNode.id].ports[fromPortIndex] = null;
        this.net[toNode.id].ports[toPortIndex] = null;
      }
      
      // Remove from visual connections
      this.connections.splice(index, 1);
    }
  }

  isPrincipalConnection(connection) {
    // Check if this connection represents an active pair in the data model
    const fromNode = connection.from.node;
    const toNode = connection.to.node;
    
    console.log('Checking if principal connection:', fromNode.label, '↔', toNode.label);
    console.log('Ports:', connection.from.port, '↔', connection.to.port);
    
    // Must be top port connections
    if (connection.from.port !== 'top' || connection.to.port !== 'top') {
      console.log('Not top ports - not principal');
      return false;
    }
    
    // Check if both agents exist in data model and are connected via port 0
    const fromAgent = this.net[fromNode.id];
    const toAgent = this.net[toNode.id];
    
    console.log('Agents in data model:', !!fromAgent, !!toAgent);
    
    if (!fromAgent || !toAgent) {
      console.log('Missing agents in data model - not principal');
      return false;
    }
    
    // Check if they are connected via port 0 (principal connection)
    const isConnected = fromAgent.ports[0] && fromAgent.ports[0].agentId === toNode.id &&
           toAgent.ports[0] && toAgent.ports[0].agentId === fromNode.id;
    
    console.log('Is connected via port 0:', isConnected);
    console.log('From agent port 0:', fromAgent.ports[0]);
    console.log('To agent port 0:', toAgent.ports[0]);
    
    return isConnected;
  }

  getActivePairs() {
    // Compute active pairs from the data model
    const activePairs = [];
    
    for (const agentId in this.net) {
      const agent = this.net[agentId];
      if (agent.ports[0] && agent.ports[0].agentId) {
        const connectedAgentId = agent.ports[0].agentId;
        const connectedAgent = this.net[connectedAgentId];
        
        // Check if this is a principal connection (both agents connected via port 0)
        if (connectedAgent && connectedAgent.ports[0] && 
            connectedAgent.ports[0].agentId === agentId) {
          // Avoid duplicates by only adding when agentId < connectedAgentId
          if (agentId < connectedAgentId) {
            activePairs.push({
              agent1: agent,
              agent2: connectedAgent,
              agent1Id: agentId,
              agent2Id: connectedAgentId
            });
          }
        }
      }
    }
    
    return activePairs;
  }

  syncGUIFromDataModel(interactionCenter = null) {
    // Update nodes based on data model
    const newNodes = [];
    const newConnections = [];
    const nodeMap = {}; // Map agent IDs to visual nodes
    const newAgentIds = []; // Track which agents are new
    
    console.log('syncGUIFromDataModel - Net has', Object.keys(this.net).length, 'agents');
    console.log('syncGUIFromDataModel - Current GUI has', this.nodes.length, 'nodes');
    
    // First pass: create all visual nodes
    for (const agentId in this.net) {
      const agent = this.net[agentId];
      const existingNode = this.nodes.find(n => n.id === agentId);
      
      let node;
      if (existingNode) {
        // Keep existing visual properties
        node = existingNode;
      } else {
        // This is a new agent created by the interaction
        newAgentIds.push(agentId);
        
        // Place new nodes around the interaction center
        let x, y;
        if (interactionCenter) {
          // Place new nodes in a circle around the interaction center
          const angle = (newAgentIds.length - 1) * (2 * Math.PI / 4); // Space them out
          const radius = 80;
          x = interactionCenter.x + Math.cos(angle) * radius;
          y = interactionCenter.y + Math.sin(angle) * radius;
        } else {
          // Fallback to random placement
          x = 100 + Math.random() * 200;
          y = 100 + Math.random() * 200;
        }
        
        node = {
          id: agentId,
          type: agent.type === 'ε' ? 'circle' : 'triangle',
          x: x,
          y: y,
          label: agent.type,
          vx: 0, // velocity x
          vy: 0, // velocity y
          orientation: agent.type === 'δ' ? 'up' : 'down' // Only δ nodes should be flipped (principal port at bottom)
        };
      }
      newNodes.push(node);
      nodeMap[agentId] = node;
    }
    
    // Second pass: create connections
    const processedConnections = new Set();
    
    for (const agentId in this.net) {
      const agent = this.net[agentId];
      
      for (let portIndex = 0; portIndex < agent.ports.length; portIndex++) {
        const portConnection = agent.ports[portIndex];
        if (portConnection && portConnection.agentId) {
          const connectedAgentId = portConnection.agentId;
          const connectedPortIndex = portConnection.portIndex;
          
          // Create a unique key for this connection to avoid duplicates
          const connectionKey = agentId < connectedAgentId ? 
            `${agentId}-${portIndex}-${connectedAgentId}-${connectedPortIndex}` :
            `${connectedAgentId}-${connectedPortIndex}-${agentId}-${portIndex}`;
          
          if (!processedConnections.has(connectionKey)) {
            processedConnections.add(connectionKey);
            
            const fromNode = nodeMap[agentId];
            const toNode = nodeMap[connectedAgentId];
            
            if (fromNode && toNode) {
              const portType = this.getPortTypeFromIndex(portIndex);
              const connectedPortType = this.getPortTypeFromIndex(connectedPortIndex);
              
              newConnections.push({
                from: { node: fromNode, port: portType },
                to: { node: toNode, port: connectedPortType }
              });
            }
          }
        }
      }
    }
    
    // Update the GUI state
    console.log('GUI sync - Old nodes:', this.nodes.length, 'New nodes:', newNodes.length);
    console.log('Old connections:', this.connections.length, 'New connections:', newConnections.length);
    console.log('GUI sync - Setting nodes to:', newNodes.map(n => n.id));
    console.log('GUI sync - Old node IDs:', this.nodes.map(n => n.id));
    console.log('GUI sync - New node IDs:', newNodes.map(n => n.id));
    this.nodes = newNodes;
    this.connections = newConnections;
  }

  getPortTypeFromIndex(portIndex) {
    // Convert data model port index to visual port type
    switch (portIndex) {
      case 0: return 'top';
      case 1: return 'bottom-left';
      case 2: return 'bottom-right';
      default: return 'top';
    }
  }

  interactWithPair(connection) {
    const fromNode = connection.from.node;
    const toNode = connection.to.node;
    
    console.log('Interacting with pair:', fromNode.label, '↔', toNode.label);
    console.log('Agent IDs:', fromNode.id, '↔', toNode.id);
    console.log('Net before interaction:', Object.keys(this.net).length, 'agents');
    console.log('Agents before:', Object.keys(this.net));
    
    // Calculate the center point of the interaction for placing new nodes
    const interactionCenter = {
      x: (fromNode.x + toNode.x) / 2,
      y: (fromNode.y + toNode.y) / 2
    };
    
    // Use data model to perform the interaction
    console.log('Net before calling interact:', Object.keys(this.net).length, 'agents');
    const newNet = interact(this.net, fromNode.id, toNode.id);
    console.log('Returned net from interact:', Object.keys(newNet).length, 'agents');
    this.net = newNet;
    
    console.log('Net after interaction:', Object.keys(this.net).length, 'agents');
    console.log('Agents after:', Object.keys(this.net));
    console.log('Net object:', this.net);
    
    // Update GUI to reflect the data model changes, using the interaction center
    this.syncGUIFromDataModel(interactionCenter);
  }

  deleteNode(node) {
    // Remove from data model
    delete this.net[node.id];
    
    // Remove all connections involving this node
    this.connections = this.connections.filter(conn => 
      conn.from.node !== node && conn.to.node !== node
    );
    
    // Remove the node
    const index = this.nodes.indexOf(node);
    if (index > -1) {
      this.nodes.splice(index, 1);
    }
  }

  duplicatorInteraction(duplicator1, duplicator2) {
    // δ-δ interaction: cross-connect auxiliary ports
    // Connect duplicator1's left auxiliary to duplicator2's right auxiliary
    // Connect duplicator1's right auxiliary to duplicator2's left auxiliary
    
    // Find auxiliary connections for both duplicators
    const duplicator1Left = this.findAuxiliaryConnection(duplicator1, 'bottom-left');
    const duplicator1Right = this.findAuxiliaryConnection(duplicator1, 'bottom-right');
    const duplicator2Left = this.findAuxiliaryConnection(duplicator2, 'bottom-left');
    const duplicator2Right = this.findAuxiliaryConnection(duplicator2, 'bottom-right');
    
    // Cross-connect: left1 ↔ right2, right1 ↔ left2
    if (duplicator1Left && duplicator2Right) {
      this.createConnectionBetweenNodes(duplicator1Left.to.node, duplicator1Left.to.port, 
                                       duplicator2Right.to.node, duplicator2Right.to.port);
    }
    if (duplicator1Right && duplicator2Left) {
      this.createConnectionBetweenNodes(duplicator1Right.to.node, duplicator1Right.to.port,
                                       duplicator2Left.to.node, duplicator2Left.to.port);
    }
    
    // Remove the original duplicators
    this.deleteNode(duplicator1);
    this.deleteNode(duplicator2);
  }

  constructorInteraction(constructor1, constructor2) {
    // γ-γ interaction: cross-connect auxiliary ports
    // Find auxiliary connections for both constructors
    const constructor1Left = this.findAuxiliaryConnection(constructor1, 'bottom-left');
    const constructor1Right = this.findAuxiliaryConnection(constructor1, 'bottom-right');
    const constructor2Left = this.findAuxiliaryConnection(constructor2, 'bottom-left');
    const constructor2Right = this.findAuxiliaryConnection(constructor2, 'bottom-right');
    
    // Cross-connect: left1 ↔ right2, right1 ↔ left2
    if (constructor1Left && constructor2Right) {
      this.createConnectionBetweenNodes(constructor1Left.to.node, constructor1Left.to.port, 
                                       constructor2Right.to.node, constructor2Right.to.port);
    }
    if (constructor1Right && constructor2Left) {
      this.createConnectionBetweenNodes(constructor1Right.to.node, constructor1Right.to.port,
                                       constructor2Left.to.node, constructor2Left.to.port);
    }
    
    // Remove the original constructors
    this.deleteNode(constructor1);
    this.deleteNode(constructor2);
  }

  duplicatorConstructorInteraction(duplicator, constructor) {
    // δ-γ interaction: cross-connect auxiliary ports
    // Find auxiliary connections
    const duplicatorLeft = this.findAuxiliaryConnection(duplicator, 'bottom-left');
    const duplicatorRight = this.findAuxiliaryConnection(duplicator, 'bottom-right');
    const constructorLeft = this.findAuxiliaryConnection(constructor, 'bottom-left');
    const constructorRight = this.findAuxiliaryConnection(constructor, 'bottom-right');
    
    // Cross-connect: δ's left ↔ γ's right, δ's right ↔ γ's left
    if (duplicatorLeft && constructorRight) {
      this.createConnectionBetweenNodes(duplicatorLeft.to.node, duplicatorLeft.to.port, 
                                       constructorRight.to.node, constructorRight.to.port);
    }
    if (duplicatorRight && constructorLeft) {
      this.createConnectionBetweenNodes(duplicatorRight.to.node, duplicatorRight.to.port,
                                       constructorLeft.to.node, constructorLeft.to.port);
    }
    
    // Remove the original nodes
    this.deleteNode(duplicator);
    this.deleteNode(constructor);
  }

  eraserDuplicatorInteraction(eraser, duplicator) {
    // ε-δ interaction: create two new ε nodes and connect them to δ's auxiliary ports
    // Find δ's auxiliary connections
    const duplicatorLeft = this.findAuxiliaryConnection(duplicator, 'bottom-left');
    const duplicatorRight = this.findAuxiliaryConnection(duplicator, 'bottom-right');
    
    // Create two new ε nodes
    const newEraser1 = this.createNodeAt('ε', eraser.x - 30, eraser.y);
    const newEraser2 = this.createNodeAt('ε', eraser.x + 30, eraser.y);
    
    // Connect each new ε to one of δ's auxiliary connections
    if (duplicatorLeft) {
      this.createConnectionBetweenNodes(newEraser1, 'top', duplicatorLeft.to.node, duplicatorLeft.to.port);
    }
    if (duplicatorRight) {
      this.createConnectionBetweenNodes(newEraser2, 'top', duplicatorRight.to.node, duplicatorRight.to.port);
    }
    
    // Remove the original nodes
    this.deleteNode(eraser);
    this.deleteNode(duplicator);
  }

  eraserConstructorInteraction(eraser, constructor) {
    // ε-γ interaction: create two new ε nodes and connect them to γ's auxiliary ports
    // Find γ's auxiliary connections
    const constructorLeft = this.findAuxiliaryConnection(constructor, 'bottom-left');
    const constructorRight = this.findAuxiliaryConnection(constructor, 'bottom-right');
    
    // Create two new ε nodes
    const newEraser1 = this.createNodeAt('ε', eraser.x - 30, eraser.y);
    const newEraser2 = this.createNodeAt('ε', eraser.x + 30, eraser.y);
    
    // Connect each new ε to one of γ's auxiliary connections
    if (constructorLeft) {
      this.createConnectionBetweenNodes(newEraser1, 'top', constructorLeft.to.node, constructorLeft.to.port);
    }
    if (constructorRight) {
      this.createConnectionBetweenNodes(newEraser2, 'top', constructorRight.to.node, constructorRight.to.port);
    }
    
    // Remove the original nodes
    this.deleteNode(eraser);
    this.deleteNode(constructor);
  }

  createNodeAt(label, x, y, orientation = 'down') {
    // Create agent in data model
    let agent;
    if (label === 'ε') {
      agent = createEraserAgent();
    } else if (label === 'δ') {
      agent = createDuplicatorAgent();
    } else if (label === 'γ') {
      agent = createConstructorAgent();
    } else if (label === 'α') {
      // For α nodes, we'll create a simple agent structure
      agent = { id: `agent_${Date.now()}_${Math.random()}`, type: 'α', ports: [null] };
    }
    
    // Add agent to data model
    this.net[agent.id] = agent;
    
    // Create visual node
    const node = {
      id: agent.id, // Use the same ID as the agent
      type: label === 'ε' ? 'circle' : 'triangle',
      x: x,
      y: y,
      label: label,
      orientation: orientation,
      vx: 0, // velocity x
      vy: 0  // velocity y
    };
    this.nodes.push(node);
    return node;
  }

  createConnectionBetweenNodes(node1, port1, node2, port2) {
    const port1Obj = { node: node1, port: { type: port1 } };
    const port2Obj = { node: node2, port: { type: port2 } };
    this.createConnection(port1Obj, port2Obj);
  }

  findAuxiliaryConnection(node, portType) {
    // Find a connection from the specified auxiliary port of the node
    return this.connections.find(conn => 
      conn.from.node === node && conn.from.port === portType
    );
  }

  reconnectAuxiliaryPorts(oldNode, newNode) {
    // Find connections to auxiliary ports of the old node
    const auxiliaryConnections = this.connections.filter(conn => 
      (conn.from.node === oldNode && conn.from.port !== 'top') ||
      (conn.to.node === oldNode && conn.to.port !== 'top')
    );
    
    for (let conn of auxiliaryConnections) {
      if (conn.from.node === oldNode) {
        // Reconnect from the new node
        const newPort = conn.from.port === 'bottom-left' ? 'bottom-left' : 'bottom-right';
        this.createConnectionBetweenNodes(newNode, newPort, conn.to.node, conn.to.port);
      } else {
        // Reconnect to the new node
        const newPort = conn.to.port === 'bottom-left' ? 'bottom-left' : 'bottom-right';
        this.createConnectionBetweenNodes(conn.from.node, conn.from.port, newNode, newPort);
      }
      
      // Remove the old connection
      this.deleteConnection(conn);
    }
  }

  addNode(type) {
    // Place new node in the center of the visible area
    const centerX = this.canvas.width / 2 - this.panOffset.x;
    const centerY = this.canvas.height / 2 - this.panOffset.y;
    
    // Add some offset for multiple nodes
    const offsetX = (this.nodes.length % 3) * 100 - 100;
    const offsetY = Math.floor(this.nodes.length / 3) * 100;
    
    // Create agent in data model
    let agent;
    if (type === 'Eraser') {
      agent = createEraserAgent();
    } else if (type === 'Duplicator') {
      agent = createDuplicatorAgent();
    } else if (type === 'Constructor') {
      agent = createConstructorAgent();
    }
    
    // Add agent to data model
    this.net[agent.id] = agent;
    
    // Create visual node
    const node = {
      id: agent.id, // Use the same ID as the agent
      type: type === 'Eraser' ? 'circle' : 'triangle',
      x: centerX + offsetX,
      y: centerY + offsetY,
      label: type === 'Eraser' ? 'ε' : (type === 'Duplicator' ? 'δ' : 'γ'),
      vx: 0, // velocity x
      vy: 0  // velocity y
    };
    this.nodes.push(node);
  }

  clearAll() {
    this.nodes = [];
    this.connections = [];
    this.net = {}; // Clear data model
    this.selectedPort = null;
    this.tempConnection = null;
  }

  updatePhysics() {
    if (!this.physicsEnabled) return;
    
    // Apply repulsion forces between all nodes
    for (let i = 0; i < this.nodes.length; i++) {
      for (let j = i + 1; j < this.nodes.length; j++) {
        const node1 = this.nodes[i];
        const node2 = this.nodes[j];
        
        const dx = node2.x - node1.x;
        const dy = node2.y - node1.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < this.minDistance && distance > 0) {
          // Calculate repulsion force
          const force = this.physicsForce * (this.minDistance - distance) / distance;
          const fx = dx * force;
          const fy = dy * force;
          
          // Apply forces (equal and opposite)
          node1.vx -= fx;
          node1.vy -= fy;
          node2.vx += fx;
          node2.vy += fy;
        }
      }
    }
    
    // Update positions and apply damping
    for (let node of this.nodes) {
      // Skip physics for nodes being dragged
      if (this.isDragging && this.dragNode === node) continue;
      
      node.x += node.vx;
      node.y += node.vy;
      
      // Apply damping
      node.vx *= this.damping;
      node.vy *= this.damping;
      
      // Keep nodes within reasonable bounds
      const margin = 50;
      if (node.x < margin) {
        node.x = margin;
        node.vx = 0;
      }
      if (node.x > this.canvas.width - margin) {
        node.x = this.canvas.width - margin;
        node.vx = 0;
      }
      if (node.y < margin) {
        node.y = margin;
        node.vy = 0;
      }
      if (node.y > this.canvas.height - margin) {
        node.y = this.canvas.height - margin;
        node.vy = 0;
      }
    }
  }

  createTestSetup() {
    // Clear existing nodes
    this.clearAll();
    
    // Create test pairs for all 6 possible interactions
    const centerX = this.canvas.width / 2 - this.panOffset.x;
    const centerY = this.canvas.height / 2 - this.panOffset.y;
    const spacing = 100;
    
    // Create all 6 interaction pairs in a 3x2 grid
    const pairs = {
      // Row 1: ε-ε, ε-δ, ε-γ
      eraserEraser1: this.createNodeAt('ε', centerX - spacing * 2, centerY - spacing),
      eraserEraser2: this.createNodeAt('ε', centerX - spacing * 2, centerY + spacing),
      
      eraserDuplicator1: this.createNodeAt('ε', centerX, centerY - spacing),
      eraserDuplicator2: this.createNodeAt('δ', centerX, centerY + spacing),
      
      eraserConstructor1: this.createNodeAt('ε', centerX + spacing * 2, centerY - spacing),
      eraserConstructor2: this.createNodeAt('γ', centerX + spacing * 2, centerY + spacing),
      
      // Row 2: δ-δ, δ-γ, γ-γ
      duplicatorDuplicator1: this.createNodeAt('δ', centerX - spacing * 2, centerY - spacing * 3, 'down'), // δ on top, normal orientation
      duplicatorDuplicator2: this.createNodeAt('δ', centerX - spacing * 2, centerY - spacing * 5, 'up'), // δ on bottom, flipped orientation
      
      duplicatorConstructor1: this.createNodeAt('γ', centerX, centerY - spacing * 3, 'down'), // γ on top, normal orientation
      duplicatorConstructor2: this.createNodeAt('δ', centerX, centerY - spacing * 5, 'up'), // δ on bottom, flipped orientation
      
      constructorConstructor1: this.createNodeAt('γ', centerX + spacing * 2, centerY - spacing * 3, 'down'), // γ on top, normal orientation
      constructorConstructor2: this.createNodeAt('γ', centerX + spacing * 2, centerY - spacing * 5, 'up') // γ on bottom, flipped orientation
    };
    
    // Create principal connections for all pairs
    this.createConnectionBetweenNodes(pairs.eraserEraser1, 'top', pairs.eraserEraser2, 'top');      // ε-ε
    this.createConnectionBetweenNodes(pairs.eraserDuplicator1, 'top', pairs.eraserDuplicator2, 'top'); // ε-δ
    this.createConnectionBetweenNodes(pairs.eraserConstructor1, 'top', pairs.eraserConstructor2, 'top'); // ε-γ
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator1, 'top', pairs.duplicatorDuplicator2, 'top'); // δ-δ
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor1, 'top', pairs.duplicatorConstructor2, 'top'); // δ-γ
    this.createConnectionBetweenNodes(pairs.constructorConstructor1, 'top', pairs.constructorConstructor2, 'top'); // γ-γ
    
    // Add auxiliary α nodes for ε-δ pair (positioned near the δ node)
    const auxAlphaEraserDuplicator1 = this.createNodeAt('α', centerX - 40, centerY + spacing);
    const auxAlphaEraserDuplicator2 = this.createNodeAt('α', centerX + 40, centerY + spacing);
    this.createConnectionBetweenNodes(pairs.eraserDuplicator2, 'bottom-left', auxAlphaEraserDuplicator1, 'top');
    this.createConnectionBetweenNodes(pairs.eraserDuplicator2, 'bottom-right', auxAlphaEraserDuplicator2, 'top');
    
    // Add auxiliary α nodes for ε-γ pair (positioned near the γ node)
    const auxAlphaEraserConstructor1 = this.createNodeAt('α', centerX + spacing * 2 - 40, centerY + spacing);
    const auxAlphaEraserConstructor2 = this.createNodeAt('α', centerX + spacing * 2 + 40, centerY + spacing);
    this.createConnectionBetweenNodes(pairs.eraserConstructor2, 'bottom-left', auxAlphaEraserConstructor1, 'top');
    this.createConnectionBetweenNodes(pairs.eraserConstructor2, 'bottom-right', auxAlphaEraserConstructor2, 'top');
    
    // Add auxiliary α nodes for δ-δ pair to make cross-connections visible
    const auxAlpha1 = this.createNodeAt('α', centerX - spacing * 2 - 40, centerY - spacing * 3);
    const auxAlpha2 = this.createNodeAt('α', centerX - spacing * 2 + 40, centerY - spacing * 3);
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator1, 'bottom-left', auxAlpha1, 'top');
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator1, 'bottom-right', auxAlpha2, 'top');
    
    const auxAlpha3 = this.createNodeAt('α', centerX - spacing * 2 - 40, centerY - spacing * 5);
    const auxAlpha4 = this.createNodeAt('α', centerX - spacing * 2 + 40, centerY - spacing * 5);
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator2, 'bottom-left', auxAlpha3, 'top');
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator2, 'bottom-right', auxAlpha4, 'top');
    
    // Add auxiliary α nodes for δ-γ pair
    const auxAlpha5 = this.createNodeAt('α', centerX - 40, centerY - spacing * 3);
    const auxAlpha6 = this.createNodeAt('α', centerX + 40, centerY - spacing * 3);
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor1, 'bottom-left', auxAlpha5, 'top');
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor1, 'bottom-right', auxAlpha6, 'top');
    
    const auxAlpha7 = this.createNodeAt('α', centerX - 40, centerY - spacing * 5);
    const auxAlpha8 = this.createNodeAt('α', centerX + 40, centerY - spacing * 5);
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor2, 'bottom-left', auxAlpha7, 'top');
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor2, 'bottom-right', auxAlpha8, 'top');
    
    // Add auxiliary α nodes for γ-γ pair
    const auxAlpha9 = this.createNodeAt('α', centerX + spacing * 2 - 40, centerY - spacing * 3);
    const auxAlpha10 = this.createNodeAt('α', centerX + spacing * 2 + 40, centerY - spacing * 3);
    this.createConnectionBetweenNodes(pairs.constructorConstructor1, 'bottom-left', auxAlpha9, 'top');
    this.createConnectionBetweenNodes(pairs.constructorConstructor1, 'bottom-right', auxAlpha10, 'top');
    
    const auxAlpha11 = this.createNodeAt('α', centerX + spacing * 2 - 40, centerY - spacing * 5);
    const auxAlpha12 = this.createNodeAt('α', centerX + spacing * 2 + 40, centerY - spacing * 5);
    this.createConnectionBetweenNodes(pairs.constructorConstructor2, 'bottom-left', auxAlpha11, 'top');
    this.createConnectionBetweenNodes(pairs.constructorConstructor2, 'bottom-right', auxAlpha12, 'top');
  }

  render() {
    // Update physics simulation
    this.updatePhysics();
    
    // Clear canvas
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    // Apply pan offset
    this.ctx.save();
    this.ctx.translate(this.panOffset.x, this.panOffset.y);
    
    // Draw connections
    this.ctx.lineCap = 'round';
    
    for (let conn of this.connections) {
      const fromPort = this.getConnectionPort(conn.from);
      const toPort = this.getConnectionPort(conn.to);
      
      if (fromPort && toPort) {
        // Check if this is a principal connection (both ports are top ports)
        const isPrincipalConnection = conn.from.port === 'top' && conn.to.port === 'top';
        const hasAlphaNode = conn.from.node.label === 'α' || conn.to.node.label === 'α';
        
        // Highlight hovered connection
        if (this.hoveredConnection === conn) {
          this.ctx.strokeStyle = '#e74c3c';
          this.ctx.lineWidth = 5;
        } else if (isPrincipalConnection && !hasAlphaNode) {
          // Highlight principal connections (no α nodes)
          this.ctx.strokeStyle = '#f39c12';
          this.ctx.lineWidth = 4;
        } else if (isPrincipalConnection && hasAlphaNode) {
          // Dull yellow for α connections (should be active but can't interact)
          this.ctx.strokeStyle = '#f1c40f';
          this.ctx.lineWidth = 4;
        } else {
          this.ctx.strokeStyle = '#34495e';
          this.ctx.lineWidth = 3;
        }
        
        this.ctx.beginPath();
        this.ctx.moveTo(fromPort.x, fromPort.y);
        this.ctx.lineTo(toPort.x, toPort.y);
        this.ctx.stroke();
      }
    }
    
    // Draw temporary connection
    if (this.selectedPort && this.tempConnection) {
      const port = this.getConnectionPort(this.selectedPort);
      if (port) {
        this.ctx.strokeStyle = '#e74c3c';
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([5, 5]);
        this.ctx.beginPath();
        this.ctx.moveTo(port.x, port.y);
        this.ctx.lineTo(this.tempConnection.x - this.panOffset.x, this.tempConnection.y - this.panOffset.y);
        this.ctx.stroke();
        this.ctx.setLineDash([]);
      }
    }
    
    // Draw nodes
    for (let node of this.nodes) {
      this.drawNode(node);
    }
    
    // Draw ports
    for (let node of this.nodes) {
      this.drawPorts(node);
    }
    
    this.ctx.restore();
    requestAnimationFrame(() => this.render());
  }

  getConnectionPort(conn) {
    const node = this.nodes.find(n => n.id === conn.node.id);
    if (!node) return null;
    
    const ports = this.getNodePorts(node);
    return ports.find(p => p.type === conn.port);
  }

  drawNode(node) {
    this.ctx.save();
    
    if (node.type === 'triangle') {
      // Draw triangle with different colors for δ, γ, and α
      if (node.label === 'δ') {
        // Duplicator - Blue
        this.ctx.fillStyle = '#3498db';
        this.ctx.strokeStyle = '#2980b9';
      } else if (node.label === 'γ') {
        // Constructor - Green
        this.ctx.fillStyle = '#2ecc71';
        this.ctx.strokeStyle = '#27ae60';
      } else if (node.label === 'α') {
        // Arbitrary term - Purple
        this.ctx.fillStyle = '#9b59b6';
        this.ctx.strokeStyle = '#8e44ad';
      } else {
        // Default triangle color
        this.ctx.fillStyle = '#3498db';
        this.ctx.strokeStyle = '#2980b9';
      }
      this.ctx.lineWidth = 2;
      
      this.ctx.beginPath();
      if (node.orientation === 'down') {
        // Triangle pointing down (N-S)
        this.ctx.moveTo(node.x, node.y - this.nodeSize / 2);
        this.ctx.lineTo(node.x - this.nodeSize / 2, node.y + this.nodeSize / 2);
        this.ctx.lineTo(node.x + this.nodeSize / 2, node.y + this.nodeSize / 2);
      } else {
        // Triangle pointing up (S-N)
        this.ctx.moveTo(node.x, node.y + this.nodeSize / 2);
        this.ctx.lineTo(node.x - this.nodeSize / 2, node.y - this.nodeSize / 2);
        this.ctx.lineTo(node.x + this.nodeSize / 2, node.y - this.nodeSize / 2);
      }
      this.ctx.closePath();
      this.ctx.fill();
      this.ctx.stroke();
    } else if (node.type === 'circle') {
      // Draw circle (Eraser - Red)
      this.ctx.fillStyle = '#e74c3c';
      this.ctx.strokeStyle = '#c0392b';
      this.ctx.lineWidth = 2;
      
      this.ctx.beginPath();
      this.ctx.arc(node.x, node.y, this.nodeSize / 2, 0, 2 * Math.PI);
      this.ctx.fill();
      this.ctx.stroke();
    }
    
    // Draw label
    this.ctx.fillStyle = '#fff';
    this.ctx.font = 'bold 16px Arial';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';
    this.ctx.fillText(node.label, node.x, node.y);
    
    this.ctx.restore();
  }

  drawPorts(node) {
    const ports = this.getNodePorts(node);
    
    for (let port of ports) {
      this.ctx.save();
      
      // Highlight selected port
      if (this.selectedPort && 
          this.selectedPort.node === node && 
          this.selectedPort.port.type === port.type) {
        this.ctx.fillStyle = '#f39c12';
        this.ctx.strokeStyle = '#e67e22';
        this.ctx.lineWidth = 3;
      } else {
        this.ctx.fillStyle = '#95a5a6';
        this.ctx.strokeStyle = '#7f8c8d';
        this.ctx.lineWidth = 2;
      }
      
      this.ctx.beginPath();
      this.ctx.arc(port.x, port.y, this.portSize / 2, 0, 2 * Math.PI);
      this.ctx.fill();
      this.ctx.stroke();
      
      this.ctx.restore();
    }
  }
}
