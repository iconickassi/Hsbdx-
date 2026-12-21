import crypto from 'node:crypto';
import type { Response } from 'express';
import { db } from '../database.ts';

export type EventType = 'system' | 'security' | 'agent_task' | 'pipeline' | 'scout' | 'council' | 'snapshot' | 'chat';
export type EventStatus = 'success' | 'info' | 'warning' | 'error';

export interface SovereignEvent {
  id: string;
  type: EventType;
  source: string;
  message: string;
  status: EventStatus;
  createdAt: string;
}

class SovereignCommBus {
  private clients = new Set<Response>();

  addSseClient(res: Response): void {
    this.clients.add(res);
    res.on('close', () => {
      this.clients.delete(res);
    });
  }

  emitEvent(type: EventType, source: string, message: string, status: EventStatus = 'info'): SovereignEvent {
    const id = `evt-${crypto.randomBytes(6).toString('hex')}`;
    const createdAt = new Date().toISOString();

    db.prepare(
      'INSERT INTO events (id, type, source, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, type, source, message, status, createdAt);

    // Keep event log bounded to latest 500 entries
    db.prepare(
      `DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY created_at DESC LIMIT 500)`
    ).run();

    const evt: SovereignEvent = { id, type, source, message, status, createdAt };
    this.broadcast('event', evt);
    return evt;
  }

  broadcast(eventName: string, payload: unknown): void {
    const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients) {
      try {
        client.write(data);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  getClientCount(): number {
    return this.clients.size;
  }
}

export const commBus = new SovereignCommBus();
