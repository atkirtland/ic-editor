/**
 * @fileoverview UI rendering logic using Cytoscape.js.
 */

/**
 * Transforms the internal Net data model into Cytoscape.js elements.
 * @param {import('./dataModel.js').Net} net The interaction net.
 * @returns {Array<object>} Cytoscape.js elements.
 */
function toCytoscapeElements(net) {
  const elements = [];
  const addedEdges = new Set();

  for (const agentId in net) {
    const agent = net[agentId];
    elements.push({
      data: { id: agent.id, type: agent.type, label: agent.type },
    });

    agent.ports.forEach((connection, portIndex) => {
      if (connection) {
        const targetAgentId = connection.agentId;
        const edgeId = [agentId, targetAgentId].sort().join("-");
        if (!addedEdges.has(edgeId) || portIndex > 0) {
          // Allow multiple aux edges
          elements.push({
            data: {
              id: `${agentId}-p${portIndex}-${targetAgentId}-p${connection.portIndex}`,
              source: agentId,
              target: targetAgentId,
              isPrincipal: portIndex === 0 && connection.portIndex === 0,
            },
          });
          if (portIndex === 0 && connection.portIndex === 0) {
            addedEdges.add(edgeId);
          }
        }
      }
    });
  }
  return elements;
}

/**
 * Initializes the Cytoscape instance.
 * @returns {cytoscape} The Cytoscape instance.
 */
export function initializeCytoscape() {
  return cytoscape({
    container: document.getElementById("cy"),
    style: [
      {
        selector: "node",
        style: {
          "background-color": (ele) => {
            const type = ele.data("type");
            if (type === "ε") return "#e74c3c"; // Red
            if (type === "δ") return "#2ecc71"; // Green
            if (type === "γ") return "#3498db"; // Blue
            return "#bdc3c7"; // Gray
          },
          color: "#fff",
          "text-valign": "center",
          "text-halign": "center",
          label: "data(label)",
          width: 45,
          height: 45,
          "font-size": 20,
          "font-weight": "bold",
        },
      },
      {
        selector: "edge",
        style: {
          width: (ele) => (ele.data("isPrincipal") ? 5 : 2.5),
          "line-color": (ele) =>
            ele.data("isPrincipal") ? "#34495e" : "#95a5a6",
          "curve-style": "bezier",
          "target-arrow-shape": "triangle",
          "target-arrow-color": (ele) =>
            ele.data("isPrincipal") ? "#34495e" : "#95a5a6",
          "arrow-scale": 1.2,
        },
      },
    ],
    layout: {
      name: "cose",
      animate: true,
      padding: 50,
      nodeRepulsion: 400000,
      idealEdgeLength: 100,
      gravity: 80,
      numIter: 1000,
    },
  });
}

/**
 * Renders or updates the graph with the current net state.
 * @param {cytoscape} cy The Cytoscape instance.
 * @param {import('./dataModel.js').Net} net The interaction net.
 */
export function renderNet(cy, net) {
  cy.elements().remove();
  cy.add(toCytoscapeElements(net));
  cy.layout({ name: "cose", animate: true, fit: true, padding: 50 }).run();
}
