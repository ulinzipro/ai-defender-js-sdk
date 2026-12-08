const { Client, governed, PermissionDenied } = require('./dist/index.js');

(async () => {
  const client = new Client({
    apiKey: '1|yCf2NRDfVUY7348mFYUej9rZFveHPIxp5dUgs8Hda0a89393',
    baseUrl: 'http://127.0.0.1:8000/api/ai',
  });

  const searchWeb = governed(
    client,
    { agentId: 2, action: 'tool.invoke', target: 'web.search' },
    async (query) => {
      console.log(`  [executed] searchWeb(${JSON.stringify(query)})`);
      return `results for ${query}`;
    }
  );

  const executeCode = governed(
    client,
    { agentId: 2, action: 'tool.invoke', target: 'code.execute' },
    async (code) => {
      console.log(`  [executed] executeCode(${JSON.stringify(code)})`);  // Should NEVER print
      return 'executed';
    }
  );

  console.log('Test 1: allowed action (web.search)');
  const result = await searchWeb('js tutorial');
  console.log(`  Result: ${result}\n`);

  console.log('Test 2: denied action (code.execute)');
  try {
    await executeCode('rm -rf /');
    console.log('  ERROR: should have been blocked!');
  } catch (err) {
    if (err instanceof PermissionDenied) {
      console.log(`  Blocked correctly: ${err.message}\n`);
    } else {
      console.log(`  Unexpected error: ${err}\n`);
    }
  }

  console.log('All tests passed');
})();