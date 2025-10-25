/**
 * @fileoverview Main application logic using canvas-based node editor.
 */

import { CanvasEditor } from "./canvasEditor.js";

// --- Application State ---
let nodeEditor = null;

// --- Initialization ---
function initialize() {
  const container = document.getElementById("cy");
  nodeEditor = new CanvasEditor(container);
  nodeEditor.initialize();
}

// --- Event Listeners ---

// Button listeners
document.getElementById("addEraser").addEventListener("click", () => {
  nodeEditor.addNode("Eraser");
});

document.getElementById("addDuplicator").addEventListener("click", () => {
  nodeEditor.addNode("Duplicator");
});

document.getElementById("addConstructor").addEventListener("click", () => {
  nodeEditor.addNode("Constructor");
});

document.getElementById("clearAll").addEventListener("click", () => {
  nodeEditor.clearAll();
});

document.getElementById("testSetup").addEventListener("click", () => {
  nodeEditor.createTestSetup();
});

// --- Initial Load ---
initialize();