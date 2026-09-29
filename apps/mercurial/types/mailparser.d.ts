declare module "mailparser" {
  export interface ParsedMail {
    messageId?: string;
    subject?: string;
    date?: Date;
    text?: string;
    html?: string | false;
    from?: {
      text?: string;
      value?: Array<{ address?: string }>;
    };
    attachments: Array<{
      content: Buffer;
      filename?: string;
      contentType?: string;
      cid?: string;
    }>;
  }

  export function simpleParser(source: string, options?: { skipHtmlToText?: boolean }): Promise<ParsedMail>;
}
