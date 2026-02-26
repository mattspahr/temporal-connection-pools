import { SimulatedConnectionPool } from './connection-pool';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createActivities(pool: SimulatedConnectionPool) {
  return {
    async queryDatabase(queryName: string): Promise<string> {
      console.log(`\n⚡ [ACTIVITY] Executing "${queryName}" | PID: ${process.pid}`);

      const conn = pool.acquire();
      console.log(
        `   🔌 [ACTIVITY] "${queryName}" using connection ${conn.id} from pool ${conn.poolId}`
      );

      // Simulate query work
      await sleep(1000);

      pool.release(conn.id);

      const result = `${queryName}: completed with conn=${conn.id}, pool=${conn.poolId}, pid=${process.pid}`;
      console.log(`   ✅ [ACTIVITY] "${queryName}" done\n`);
      return result;
    },
  };
}

export type Activities = ReturnType<typeof createActivities>;
