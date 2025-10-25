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
    
    // Handle right-click for panning
    if (e.button === 2) { // Right mouse button
      this.isPanning = true;
      this.panStart = { x, y };
      this.canvas.style.cursor = 'grabbing';
      return;
    }
    
    // Handle left-click for node/port interactions
    if (e.button === 0) { // Left mouse button
      // Check if clicking on a connection (edge)
      const connection = this.getConnectionAt(x, y);
      if (connection) {
        // Delete the connection
        this.deleteConnection(connection);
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

  addNode(type) {
    const node = {
      id: Date.now() + Math.random(),
      type: type === 'Eraser' ? 'circle' : 'triangle',
      x: 100 + this.nodes.length * 150,
      y: 200,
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
        // Highlight hovered connection
        if (this.hoveredConnection === conn) {
          this.ctx.strokeStyle = '#e74c3c';
          this.ctx.lineWidth = 5;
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
      // Draw triangle
      this.ctx.fillStyle = '#3498db';
      this.ctx.strokeStyle = '#2980b9';
      this.ctx.lineWidth = 2;
      
      this.ctx.beginPath();
      this.ctx.moveTo(node.x, node.y - this.nodeSize / 2);
      this.ctx.lineTo(node.x - this.nodeSize / 2, node.y + this.nodeSize / 2);
      this.ctx.lineTo(node.x + this.nodeSize / 2, node.y + this.nodeSize / 2);
      this.ctx.closePath();
      this.ctx.fill();
      this.ctx.stroke();
    } else if (node.type === 'circle') {
      // Draw circle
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
