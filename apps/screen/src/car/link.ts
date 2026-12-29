import type { CommandArgs, CommandName, CommandResult, SignalPatch } from '@e90/protocol'

/**
 * - connecting: no answer yet, or lost and trying again
 * - online: values are coming in
 * - incompatible: the other side speaks another version of the protocol
 */
export type LinkStatus = 'connecting' | 'online' | 'incompatible'

export type LinkEvents = {
  signals(values: SignalPatch): void
  status(status: LinkStatus): void
}

/** The only door between the screen and a car. One implementation per way of reaching it, in `adapters/`. */
export type CarLink = {
  /** Starts listening. Returns the function that closes everything. */
  open(events: LinkEvents): () => void
  /** Always answers: a lost link gives `offline`. */
  send<N extends CommandName>(name: N, args: CommandArgs<N>): Promise<CommandResult>
}
