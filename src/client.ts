import { Client, Connection } from '@temporalio/client';
import { connectionPoolTestWorkflow } from './workflows';
import { v4 as uuidv4 } from 'uuid';

async function run() {
  const connection = await Connection.connect({ address: 'localhost:7233' });
  const client = new Client({ connection });

  const workflowId = `connection-pool-test-${uuidv4().slice(0, 8)}`;

  console.log(`\n📋 [CLIENT] Starting workflow: ${workflowId}\n`);

  const handle = await client.workflow.start(connectionPoolTestWorkflow, {
    taskQueue: 'connection-pool-test',
    workflowId,
  });

  console.log(`   Workflow started. Waiting for result...\n`);

  const result = await handle.result();

  console.log(`\n📋 [CLIENT] Workflow completed! Results:`);
  for (const line of result) {
    console.log(`   - ${line}`);
  }
  console.log('');

  await connection.close();
}

run().catch((err) => {
  console.error('Client failed:', err);
  process.exit(1);
});
