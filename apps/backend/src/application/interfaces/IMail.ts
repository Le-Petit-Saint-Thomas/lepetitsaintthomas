export interface IMail {
  send(parameters: {
    to: string;
    subject: string;
    html: string;
    replyTo?: string;
  }): Promise<{ response: string }>;
}
