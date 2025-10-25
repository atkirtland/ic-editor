/**
 * @fileoverview Main application logic and event handling.
 */

import {
  createEraserAgent,
  createDuplicatorAgent,
  createConstructorAgent,
  connect,
  interact,
} from "./dataModel.js";

import { initializeCytoscape, renderNet } from "./ui.js";

// --- Application State ---
let currentNet = {};

// --- Initialization ---
const cy = initializeCytoscape();

// Create an initial net for demonstration
function initializeDemoNet() {
  const delta1 = createDuplicatorAgent();
  const delta2 = createDuplicatorAgent();
  const gamma1 = createConstructorAgent();

  currentNet[delta1.id] = delta1;
  currentNet[delta2.id] = delta2;
  currentNet[gamma1.id] = gamma1;

  // An active pair
  connect(currentNet, delta1.id, 0, delta2.id, 0);
  // An auxiliary connection
  connect(currentNet, delta1.id, 1, gamma1.id, 1);
}

// --- Event Listeners ---

// Button listeners
document.getElementById("addEraser").addEventListener("click", () => {
  const newAgent = createEraserAgent();
  currentNet[newAgent.id] = newAgent;
  renderNet(cy, currentNet);
});

document.getElementById("addDuplicator").addEventListener("click", () => {
  const newAgent = createDuplicatorAgent();
  currentNet[newAgent.id] = newAgent;
  renderNet(cy, currentNet);
});

document.getElementById("addConstructor").addEventListener("click", () => {
  const newAgent = createConstructorAgent();
  currentNet[newAgent.id] = newAgent;
  renderNet(cy, currentNet);
});

document.getElementById("clearAll").addEventListener("click", () => {
  currentNet = {};
  renderNet(cy, currentNet);
});

// Cytoscape event listeners
cy.on("cxttap", (evt) => {
  if (evt.target === cy) {
    // Right-clicked on the background
    const type = document.getElementById("agent-type-select").value;
    let newAgent;
    if (type === "ε") newAgent = createEraserAgent();
    else if (type === "δ") newAgent = createDuplicatorAgent();
    else newAgent = createConstructorAgent();

    currentNet[newAgent.id] = newAgent;
    renderNet(cy, currentNet);
  }
});

cy.on("tap", "node", (evt) => {
  const nodeId = evt.target.id();
  const nodeType = evt.target.data('type');
  
  if (nodeType === 'port') {
    // Handle port interactions
    const parentAgentId = evt.target.data('parentAgent');
    const portIndex = evt.target.data('portIndex');
    const agent = currentNet[parentAgentId];
    
    if (!agent || !agent.ports[portIndex]) return; // Not an active port
    
    const connectedAgentId = agent.ports[portIndex].agentId;
    const connectedAgent = currentNet[connectedAgentId];
    const connectedPortIndex = agent.ports[portIndex].portIndex;
    
    // Check if it's a valid active pair (both principal ports)
    if (connectedAgent && connectedAgent.ports[connectedPortIndex]?.agentId === parentAgentId && 
        portIndex === 0 && connectedPortIndex === 0) {
      interact(currentNet, parentAgentId, connectedAgentId);
      renderNet(cy, currentNet);
    }
  } else if (nodeType !== 'dangling-target') {
    // Handle combinator interactions (legacy support)
    const agentId = nodeId;
    const agent = currentNet[agentId];

    if (!agent || !agent.ports[0]) return; // Not an active port

    const connectedAgentId = agent.ports[0].agentId;
    const connectedAgent = currentNet[connectedAgentId];

    // Check if it's a valid active pair
    if (connectedAgent && connectedAgent.ports[0]?.agentId === agentId) {
      interact(currentNet, agentId, connectedAgentId);
      renderNet(cy, currentNet);
    }
  }
});

// --- Initial Load ---
initializeDemoNet();
renderNet(cy, currentNet);
