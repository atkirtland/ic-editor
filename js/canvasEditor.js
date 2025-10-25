/**
 * @fileoverview Simple canvas-based node editor for interaction nets.
 * Renders triangles (δ, γ) and circles (ε) with ports for connections.
 */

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
      // 1 top port, 2 bottom ports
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
      this.connections.splice(index, 1);
    }
  }

  isPrincipalConnection(connection) {
    // Only connections between top ports of non-α nodes are active pairs
    return connection.from.port === 'top' && 
           connection.to.port === 'top' &&
           connection.from.node.label !== 'α' && 
           connection.to.node.label !== 'α';
  }

  interactWithPair(connection) {
    const fromNode = connection.from.node;
    const toNode = connection.to.node;
    
    // Remove the principal connection
    this.deleteConnection(connection);
    
    // Apply interaction rules based on node types
    if (fromNode.label === 'ε' && toNode.label === 'ε') {
      // ε-ε interaction: both nodes are erased
      this.deleteNode(fromNode);
      this.deleteNode(toNode);
    } else if (fromNode.label === 'δ' && toNode.label === 'δ') {
      // δ-δ interaction: cross-connect the auxiliary ports
      this.duplicatorInteraction(fromNode, toNode);
    } else if (fromNode.label === 'γ' && toNode.label === 'γ') {
      // γ-γ interaction: cross-connect the auxiliary ports
      this.constructorInteraction(fromNode, toNode);
    } else if ((fromNode.label === 'δ' && toNode.label === 'γ') || 
               (fromNode.label === 'γ' && toNode.label === 'δ')) {
      // δ-γ interaction: cross-connect auxiliary ports
      this.duplicatorConstructorInteraction(fromNode, toNode);
    } else if ((fromNode.label === 'ε' && toNode.label === 'δ') || 
               (fromNode.label === 'δ' && toNode.label === 'ε')) {
      // ε-δ interaction: connect ε to δ's auxiliary ports
      this.eraserDuplicatorInteraction(fromNode, toNode);
    } else if ((fromNode.label === 'ε' && toNode.label === 'γ') || 
               (fromNode.label === 'γ' && toNode.label === 'ε')) {
      // ε-γ interaction: connect ε to γ's auxiliary ports
      this.eraserConstructorInteraction(fromNode, toNode);
    }
  }

  deleteNode(node) {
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
    const node = {
      id: Date.now() + Math.random(),
      type: label === 'ε' ? 'circle' : 'triangle',
      x: x,
      y: y,
      label: label,
      orientation: orientation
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
    
    const node = {
      id: Date.now() + Math.random(),
      type: type === 'Eraser' ? 'circle' : 'triangle',
      x: centerX + offsetX,
      y: centerY + offsetY,
      label: type === 'Eraser' ? 'ε' : (type === 'Duplicator' ? 'δ' : 'γ')
    };
    this.nodes.push(node);
  }

  clearAll() {
    this.nodes = [];
    this.connections = [];
    this.selectedPort = null;
    this.tempConnection = null;
  }

  createTestSetup() {
    // Clear existing nodes
    this.clearAll();
    
    // Create 12 nodes (2 of each type) arranged in isolated pairs
    const centerX = this.canvas.width / 2 - this.panOffset.x;
    const centerY = this.canvas.height / 2 - this.panOffset.y;
    const spacing = 120;
    
    // Create 6 isolated pairs
    const pairs = {
      // ε-ε pair
      eraserEraser1: this.createNodeAt('ε', centerX - 2 * spacing, centerY - 1.5 * spacing),
      eraserEraser2: this.createNodeAt('ε', centerX - 2 * spacing, centerY - 0.5 * spacing),
      
      // ε-δ pair
      eraserDuplicator1: this.createNodeAt('ε', centerX - 2 * spacing, centerY + 0.5 * spacing),
      eraserDuplicator2: this.createNodeAt('δ', centerX - 2 * spacing, centerY + 1.5 * spacing),
      
      // ε-γ pair
      eraserConstructor1: this.createNodeAt('ε', centerX, centerY - 1.5 * spacing),
      eraserConstructor2: this.createNodeAt('γ', centerX, centerY - 0.5 * spacing),
      
      // δ-γ pair (opposite orientations)
      duplicatorConstructor1: this.createNodeAt('δ', centerX, centerY + 0.5 * spacing, 'up'),
      duplicatorConstructor2: this.createNodeAt('γ', centerX, centerY + 1.5 * spacing, 'down'),
      
      // δ-δ pair
      duplicatorDuplicator1: this.createNodeAt('δ', centerX + 2 * spacing, centerY - 1.5 * spacing),
      duplicatorDuplicator2: this.createNodeAt('δ', centerX + 2 * spacing, centerY - 0.5 * spacing),
      
      // γ-γ pair
      constructorConstructor1: this.createNodeAt('γ', centerX + 2 * spacing, centerY + 0.5 * spacing),
      constructorConstructor2: this.createNodeAt('γ', centerX + 2 * spacing, centerY + 1.5 * spacing)
    };
    
    // Create only the principal connections for each isolated pair
    this.createConnectionBetweenNodes(pairs.eraserEraser1, 'top', pairs.eraserEraser2, 'top');      // ε-ε
    this.createConnectionBetweenNodes(pairs.eraserDuplicator1, 'top', pairs.eraserDuplicator2, 'top');  // ε-δ
    this.createConnectionBetweenNodes(pairs.eraserConstructor1, 'top', pairs.eraserConstructor2, 'top'); // ε-γ
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor1, 'top', pairs.duplicatorConstructor2, 'top'); // δ-γ
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator1, 'top', pairs.duplicatorDuplicator2, 'top'); // δ-δ
    this.createConnectionBetweenNodes(pairs.constructorConstructor1, 'top', pairs.constructorConstructor2, 'top'); // γ-γ
    
    // Add auxiliary α nodes to make cross-connections visible
    // For ε-δ pair: add α nodes to δ's auxiliary ports
    const auxAlpha1 = this.createNodeAt('α', centerX - 2 * spacing - 40, centerY + 1.5 * spacing);
    const auxAlpha2 = this.createNodeAt('α', centerX - 2 * spacing + 40, centerY + 1.5 * spacing);
    this.createConnectionBetweenNodes(pairs.eraserDuplicator2, 'bottom-left', auxAlpha1, 'top');
    this.createConnectionBetweenNodes(pairs.eraserDuplicator2, 'bottom-right', auxAlpha2, 'top');
    
    // For ε-γ pair: add α nodes to γ's auxiliary ports
    const auxAlpha3 = this.createNodeAt('α', centerX - 40, centerY - 0.5 * spacing);
    const auxAlpha4 = this.createNodeAt('α', centerX + 40, centerY - 0.5 * spacing);
    this.createConnectionBetweenNodes(pairs.eraserConstructor2, 'bottom-left', auxAlpha3, 'top');
    this.createConnectionBetweenNodes(pairs.eraserConstructor2, 'bottom-right', auxAlpha4, 'top');
    
    // For δ-γ pair: add α nodes to both auxiliary ports
    const auxAlpha5 = this.createNodeAt('α', centerX - 40, centerY + 0.5 * spacing);
    const auxAlpha6 = this.createNodeAt('α', centerX + 40, centerY + 0.5 * spacing);
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor1, 'bottom-left', auxAlpha5, 'top');
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor1, 'bottom-right', auxAlpha6, 'top');
    
    const auxAlpha7 = this.createNodeAt('α', centerX - 40, centerY + 1.5 * spacing);
    const auxAlpha8 = this.createNodeAt('α', centerX + 40, centerY + 1.5 * spacing);
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor2, 'bottom-left', auxAlpha7, 'top');
    this.createConnectionBetweenNodes(pairs.duplicatorConstructor2, 'bottom-right', auxAlpha8, 'top');
    
    // For δ-δ pair: add α nodes to auxiliary ports
    const auxAlpha9 = this.createNodeAt('α', centerX + 2 * spacing - 40, centerY - 1.5 * spacing);
    const auxAlpha10 = this.createNodeAt('α', centerX + 2 * spacing + 40, centerY - 1.5 * spacing);
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator1, 'bottom-left', auxAlpha9, 'top');
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator1, 'bottom-right', auxAlpha10, 'top');
    
    const auxAlpha11 = this.createNodeAt('α', centerX + 2 * spacing - 40, centerY - 0.5 * spacing);
    const auxAlpha12 = this.createNodeAt('α', centerX + 2 * spacing + 40, centerY - 0.5 * spacing);
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator2, 'bottom-left', auxAlpha11, 'top');
    this.createConnectionBetweenNodes(pairs.duplicatorDuplicator2, 'bottom-right', auxAlpha12, 'top');
    
    // For γ-γ pair: add α nodes to auxiliary ports
    const auxAlpha13 = this.createNodeAt('α', centerX + 2 * spacing - 40, centerY + 0.5 * spacing);
    const auxAlpha14 = this.createNodeAt('α', centerX + 2 * spacing + 40, centerY + 0.5 * spacing);
    this.createConnectionBetweenNodes(pairs.constructorConstructor1, 'bottom-left', auxAlpha13, 'top');
    this.createConnectionBetweenNodes(pairs.constructorConstructor1, 'bottom-right', auxAlpha14, 'top');
    
    const auxAlpha15 = this.createNodeAt('α', centerX + 2 * spacing - 40, centerY + 1.5 * spacing);
    const auxAlpha16 = this.createNodeAt('α', centerX + 2 * spacing + 40, centerY + 1.5 * spacing);
    this.createConnectionBetweenNodes(pairs.constructorConstructor2, 'bottom-left', auxAlpha15, 'top');
    this.createConnectionBetweenNodes(pairs.constructorConstructor2, 'bottom-right', auxAlpha16, 'top');
  }

  render() {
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
