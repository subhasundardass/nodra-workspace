export enum SystemRole {
  ADMINISTRATOR = "Administrator",
  SYSTEM_MANAGER = "System Manager",
}

export type SystemRoleName = (typeof SystemRole)[keyof typeof SystemRole];
