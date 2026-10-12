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
      partId?: string | null;
    }>;
  }

  export function simpleParser(source: string | Buffer, options?: { skipHtmlToText?: boolean }): Promise<ParsedMail>;
}
