/**
 * @fileoverview Data model and interaction logic for interaction nets.
 */

/**
 * The type of an agent, corresponding to the basic interaction combinators.
 * @typedef {'ε' | 'δ' | 'γ'} AgentType
 */

/**
 * Represents an agent in the interaction net.
 * @typedef {object} Agent
 * @property {string} id - A unique identifier for the agent.
 * @property {AgentType} type - The type of the agent (ε, δ, or γ).
 * @property {Array<{agentId: string, portIndex: number} | null>} ports
 */

/**
 * Represents the entire interaction net as a collection of agents.
 * @typedef {Object<string, Agent>} Net
 */

let nextAgentId = 0;

/** Creates a new Eraser (ε) agent. */
export function createEraserAgent() {
  return { id: `agent_${nextAgentId++}`, type: "ε", ports: [null] };
}

/** Creates a new Duplicator (δ) agent. */
export function createDuplicatorAgent() {
  return { id: `agent_${nextAgentId++}`, type: "δ", ports: [null, null, null] };
}

/** Creates a new Constructor (γ) agent. */
export function createConstructorAgent() {
  return { id: `agent_${nextAgentId++}`, type: "γ", ports: [null, null, null] };
}

/**
 * Connects two ports in the net.
 * @param {Net} net
 * @param {string} agentId1
 * @param {number} portIndex1
 * @param {string} agentId2
 * @param {number} portIndex2
 */
export function connect(net, agentId1, portIndex1, agentId2, portIndex2) {
  if (net[agentId1] && net[agentId2]) {
    net[agentId1].ports[portIndex1] = {
      agentId: agentId2,
      portIndex: portIndex2,
    };
    net[agentId2].ports[portIndex2] = {
      agentId: agentId1,
      portIndex: portIndex1,
    };
  }
}

/**
 * Performs an interaction between two agents in an active pair.
 * @param {Net} net
 * @param {string} agentId1
 * @param {string} agentId2
 * @returns {Net} The modified net.
 */
export function interact(net, agentId1, agentId2) {
  const agent1 = net[agentId1];
  const agent2 = net[agentId2];

  if (!agent1 || !agent2) {
    console.log('Missing agents:', agentId1, agentId2);
    return net;
  }

  const interactionType = [agent1.type, agent2.type].sort().join("");
  console.log('Interaction type:', interactionType);

  // Rule: ε ↔ ε (Both erased)
  if (interactionType === "εε") {
    console.log('Executing ε-ε interaction');
    console.log('Deleting agents:', agentId1, agentId2);
    console.log('Net before deletion:', Object.keys(net));
    // Both agents are simply deleted
    delete net[agentId1];
    delete net[agentId2];
    console.log('Net after deletion:', Object.keys(net));
  }
  // Rule: ε ↔ δ (Eraser-Duplicator)
  else if (interactionType === "δε") {
    const delta = agent1.type === "δ" ? agent1 : agent2;
    const eraser = agent1.type === "ε" ? agent1 : agent2;

    const eraserA = createEraserAgent();
    const eraserB = createEraserAgent();
    net[eraserA.id] = eraserA;
    net[eraserB.id] = eraserB;

    const deltaAux1 = delta.ports[1];
    const deltaAux2 = delta.ports[2];

    if (deltaAux1)
      connect(net, deltaAux1.agentId, deltaAux1.portIndex, eraserA.id, 0);
    if (deltaAux2)
      connect(net, deltaAux2.agentId, deltaAux2.portIndex, eraserB.id, 0);

    delete net[agentId1];
    delete net[agentId2];
  }
  // Rule: ε ↔ γ (Eraser-Constructor)
  else if (interactionType === "γε") {
    console.log('Executing ε-γ interaction');
    const gamma = agent1.type === "γ" ? agent1 : agent2;
    const eraser = agent1.type === "ε" ? agent1 : agent2;

    const eraserA = createEraserAgent();
    const eraserB = createEraserAgent();
    net[eraserA.id] = eraserA;
    net[eraserB.id] = eraserB;

    const gammaAux1 = gamma.ports[1];
    const gammaAux2 = gamma.ports[2];

    if (gammaAux1)
      connect(net, gammaAux1.agentId, gammaAux1.portIndex, eraserA.id, 0);
    if (gammaAux2)
      connect(net, gammaAux2.agentId, gammaAux2.portIndex, eraserB.id, 0);

    delete net[agentId1];
    delete net[agentId2];
  }
  // Rule: δ ↔ δ (Duplicator-Duplicator - Cross-connect)
  else if (interactionType === "δδ") {
    const delta1Aux1 = agent1.ports[1];
    const delta1Aux2 = agent1.ports[2];
    const delta2Aux1 = agent2.ports[1];
    const delta2Aux2 = agent2.ports[2];

    // Cross-connect: left1 ↔ right2, right1 ↔ left2
    if (delta1Aux1 && delta2Aux2)
      connect(
        net,
        delta1Aux1.agentId,
        delta1Aux1.portIndex,
        delta2Aux2.agentId,
        delta2Aux2.portIndex,
      );
    if (delta1Aux2 && delta2Aux1)
      connect(
        net,
        delta1Aux2.agentId,
        delta1Aux2.portIndex,
        delta2Aux1.agentId,
        delta2Aux1.portIndex,
      );

    delete net[agentId1];
    delete net[agentId2];
  }
  // Rule: δ ↔ γ (Duplicator-Constructor)
  else if (interactionType === "γδ") {
    const delta = agent1.type === "δ" ? agent1 : agent2;
    const gamma = agent1.type === "γ" ? agent1 : agent2;

    // Create 2 new δ nodes and 2 new γ nodes
    const deltaA = createDuplicatorAgent();
    const deltaB = createDuplicatorAgent();
    const gammaA = createConstructorAgent();
    const gammaB = createConstructorAgent();
    net[deltaA.id] = deltaA;
    net[deltaB.id] = deltaB;
    net[gammaA.id] = gammaA;
    net[gammaB.id] = gammaB;

    const deltaAux1 = delta.ports[1];
    const deltaAux2 = delta.ports[2];
    const gammaAux1 = gamma.ports[1];
    const gammaAux2 = gamma.ports[2];

    // Connect outer auxiliary ports (delta's aux to new gammas)
    if (deltaAux1)
      connect(net, deltaAux1.agentId, deltaAux1.portIndex, gammaA.id, 0);
    if (deltaAux2)
      connect(net, deltaAux2.agentId, deltaAux2.portIndex, gammaB.id, 0);

    // Connect inner auxiliary ports (gamma's aux to new deltas) - flipped
    if (gammaAux1)
      connect(net, gammaAux1.agentId, gammaAux1.portIndex, deltaB.id, 0);
    if (gammaAux2)
      connect(net, gammaAux2.agentId, gammaAux2.portIndex, deltaA.id, 0);

    // Cross-connect the new nodes' auxiliary ports in the correct pattern
    // γA2 - δA1, γA1 - δB1, γB1 - δB2, γB2 - δA2
    connect(net, gammaA.id, 2, deltaA.id, 1);
    connect(net, gammaA.id, 1, deltaB.id, 1);
    connect(net, gammaB.id, 1, deltaB.id, 2);
    connect(net, gammaB.id, 2, deltaA.id, 2);

    delete net[agentId1];
    delete net[agentId2];
  }
  // Rule: γ ↔ γ (Constructor-Constructor - Cross-connect)
  else if (interactionType === "γγ") {
    console.log('Executing γ-γ interaction');
    const gamma1Aux1 = agent1.ports[1];
    const gamma1Aux2 = agent1.ports[2];
    const gamma2Aux1 = agent2.ports[1];
    const gamma2Aux2 = agent2.ports[2];

    // Cross-connect: left1 ↔ right2, right1 ↔ left2
    if (gamma1Aux1 && gamma2Aux2)
      connect(
        net,
        gamma1Aux1.agentId,
        gamma1Aux1.portIndex,
        gamma2Aux2.agentId,
        gamma2Aux2.portIndex,
      );
    if (gamma1Aux2 && gamma2Aux1)
      connect(
        net,
        gamma1Aux2.agentId,
        gamma1Aux2.portIndex,
        gamma2Aux1.agentId,
        gamma2Aux1.portIndex,
      );

    delete net[agentId1];
    delete net[agentId2];
  }

  return net;
}
