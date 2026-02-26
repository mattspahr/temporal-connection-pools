import { Worker, NativeConnection } from '@temporalio/worker';
import { SimulatedConnectionPool } from './connection-pool';
import { createActivities } from './activities';

async function run() {
  // Parse --crash-after N from argv
  let crashAfter: number | null = null;
  const crashIdx = process.argv.indexOf('--crash-after');
  if (crashIdx !== -1 && process.argv[crashIdx + 1]) {
    crashAfter = parseInt(process.argv[crashIdx + 1], 10);
    console.log(`\n⚠️  Worker will CRASH after ${crashAfter} activity completion(s)\n`);
  }

  // Create the simulated connection pool (this is what we're observing)
  const pool = new SimulatedConnectionPool();

  // Create activities bound to this pool instance
  const baseActivities = createActivities(pool);

  // Wrap activities with crash-after logic if needed
  let completionCount = 0;
  const activities = crashAfter !== null
    ? {
        async queryDatabase(queryName: string): Promise<string> {
          const result = await baseActivities.queryDatabase(queryName);
          completionCount++;
          console.log(`   📊 [CRASH TRACKER] Completions: ${completionCount}/${crashAfter}`);
          if (completionCount >= crashAfter!) {
            console.log(`\n💥 [CRASH] Simulating worker crash after ${completionCount} activities!\n`);
            process.exit(1);
          }
          return result;
        },
      }
    : baseActivities;

  const connection = await NativeConnection.connect({ address: 'localhost:7233' });

  const worker = await Worker.create({
    connection,
    namespace: 'default',
    taskQueue: 'connection-pool-test',
    workflowsPath: require.resolve('./workflows'),
    activities,
  });

  console.log(`\n🚀 [WORKER] Started | PID: ${process.pid} | Task Queue: connection-pool-test`);
  if (crashAfter !== null) {
    console.log(`   Will crash after ${crashAfter} activity completion(s)`);
  }
  console.log('');

  // Graceful shutdown
  const shutdown = async () => {
    console.log('\n🛑 [WORKER] Shutting down...');
    await worker.shutdown();
    pool.destroy();
    await connection.close();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await worker.run();
}

run().catch((err) => {
  console.error('Worker failed:', err);
  process.exit(1);
});
