/**
 * Asignacion de sessionId por ticket (sprint 01 T1.3).
 * - AYK<ip>:<puerto>;<ticket> en el login guarda ticket -> s (ServerSelected.java:77).
 * - AT<ticket> en el game hereda la s del ticket (GameClient.java:2132-2168).
 * - HS<ticket> en el game guarda el ticket de cambio -> s (GameClient.java:567-586).
 * - #S + ticket en un login nuevo hereda la s del ticket de cambio
 *   (login/packet/PacketHandler.java:24-34).
 */
export class Correlator {
  private heroCount = 0;
  private guestCount = 0;
  private tickets = new Map<string, string>();
  private switchTickets = new Map<string, string>();

  nextHero(): string {
    this.heroCount += 1;
    return `h${this.heroCount}`;
  }

  nextGuest(): string {
    this.guestCount += 1;
    return `g${this.guestCount}`;
  }

  /** Ticket del AYK (id de cuenta). Un solo uso: se borra al consumirlo. */
  registerTicket(ticket: string, s: string): void {
    this.tickets.set(ticket, s);
  }

  takeTicket(ticket: string): string | undefined {
    const s = this.tickets.get(ticket);
    if (s !== undefined) this.tickets.delete(ticket);
    return s;
  }

  /** Ticket de cambio del HS (SW<accId>_<ms>_<uuid>). Un solo uso. */
  registerSwitch(ticket: string, s: string): void {
    this.switchTickets.set(ticket, s);
  }

  takeSwitch(ticket: string): string | undefined {
    const s = this.switchTickets.get(ticket);
    if (s !== undefined) this.switchTickets.delete(ticket);
    return s;
  }

  peekSwitch(ticket: string): string | undefined {
    return this.switchTickets.get(ticket);
  }
}
