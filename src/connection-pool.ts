import { v4 as uuidv4 } from 'uuid';

interface Connection {
  id: string;
  poolId: string;
  createdAt: Date;
}

export class SimulatedConnectionPool {
  readonly poolId: string;
  readonly pid: number;
  private connections: Map<string, Connection> = new Map();
  private activeCount = 0;
  private totalCreated = 0;

  constructor() {
    this.poolId = uuidv4().slice(0, 8);
    this.pid = process.pid;
    const timestamp = new Date().toISOString();
    console.log(
      `\n🏊 [POOL CREATED] Pool ID: ${this.poolId} | PID: ${this.pid} | Time: ${timestamp}\n`
    );
  }

  acquire(): Connection {
    const connId = uuidv4().slice(0, 8);
    this.totalCreated++;
    this.activeCount++;

    const conn: Connection = {
      id: connId,
      poolId: this.poolId,
      createdAt: new Date(),
    };
    this.connections.set(connId, conn);

    console.log(
      `   📤 [POOL ${this.poolId}] ACQUIRE connection ${connId} | ` +
      `Active: ${this.activeCount} | Total created: ${this.totalCreated} | PID: ${this.pid}`
    );

    return conn;
  }

  release(connId: string): void {
    if (!this.connections.has(connId)) {
      console.log(`   ⚠️  [POOL ${this.poolId}] RELEASE unknown connection ${connId}`);
      return;
    }
    this.connections.delete(connId);
    this.activeCount--;

    console.log(
      `   📥 [POOL ${this.poolId}] RELEASE connection ${connId} | ` +
      `Active: ${this.activeCount} | PID: ${this.pid}`
    );
  }

  destroy(): void {
    console.log(
      `\n💀 [POOL DESTROYED] Pool ID: ${this.poolId} | ` +
      `Remaining connections: ${this.activeCount} | PID: ${this.pid}\n`
    );
    this.connections.clear();
    this.activeCount = 0;
  }

  getStats() {
    return {
      poolId: this.poolId,
      pid: this.pid,
      activeCount: this.activeCount,
      totalCreated: this.totalCreated,
    };
  }
}
