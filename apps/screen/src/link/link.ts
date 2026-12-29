import type { CommandResult } from '@e90/protocol'

/**
 * - connecting: no answer yet, or lost and trying again
 * - online: values are coming in
 * - incompatible: the other side speaks another version of the protocol
 */
export type LinkStatus = 'connecting' | 'online' | 'incompatible'

export type LinkIdentity = { name: string; software: string }

export type LinkEvents<Values> = {
  values(values: Values): void
  status(status: LinkStatus): void
  identity(identity: LinkIdentity): void
}

/** The only door between the screen and the outside (car or head unit). One implementation per way of reaching it. */
export type Link<Values, Commands> = {
  /** Starts listening. Returns the function that closes everything. */
  open(events: LinkEvents<Values>): () => void
  /** Always answers: a lost link gives `offline`. */
  send<N extends keyof Commands & string>(name: N, args: Commands[N]): Promise<CommandResult>
  /** Milliseconds for one round trip, null when there is no answer. */
  ping(): Promise<number | null>
}
