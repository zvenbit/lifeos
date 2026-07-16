export type AgentPermission = "read:action" | "read:wealth" | "read:knowledge" | "read:life" | "write:draft";

export interface LifeAgent {
  id: string;
  name: string;
  description: string;
  permissions: AgentPermission[];
  requiresConfirmation: true;
}

export const builtInAgents: LifeAgent[] = [
  { id: "research", name: "研究助手", description: "收集、比较并提炼资料", permissions: ["read:knowledge", "write:draft"], requiresConfirmation: true },
  { id: "review", name: "复盘助手", description: "从跨领域数据中发现模式", permissions: ["read:action", "read:wealth", "read:life", "write:draft"], requiresConfirmation: true },
];
