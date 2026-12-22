export interface CommandContext {
  sock: any;
  msg: any;
  from: string;
  senderNum: string;
  text: string;
  command: string;
  args: string[];
}

export interface BotCommand {
  name: string;
  aliases?: string[];
  description: string;
  execute: (ctx: CommandContext) => Promise<void>;
}
