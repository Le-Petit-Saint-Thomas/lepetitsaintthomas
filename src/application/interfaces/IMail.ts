export interface IMail {
  send(parameters: { to: string; subject: string; html: string }): Promise<{ response: string }>;
}
