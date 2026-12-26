const assert = require('node:assert/strict');
const { test } = require('node:test');
const { getExecuteFunctions, getExecuteSingleFunctions } = require('n8n-core');
const { LoggerProxy, RoutingNode, Workflow } = require('n8n-workflow');
const { Habitica } = require('../dist/nodes/Habitica/Habitica.node');

LoggerProxy.init({ log() {} });
const habitica = new Habitica();
const cloud = 'https://habitica.com/api/v3/';
const custom = 'https://example.invalid/api/v3/';
const first = '29edd71b-ba92-44af-a825-52676841bead';
const second = '647903fe-a467-4096-ac28-3d9ffb12c8eb';

// Use n8n's parameter defaults, expression evaluator and declarative routing.
// Only the outgoing HTTP call is replaced. No Habitica credentials are needed.
async function run(parameters, { input = [{}], credentials = {}, requests = [] } = {}) {
  const node = {
    name: 'Habitica', type: 'n8n-nodes-habitica.habitica', typeVersion: 1,
    position: [0, 0], parameters: structuredClone(parameters),
  };
  const workflow = new Workflow({
    nodes: [node], connections: {},
    nodeTypes: { getByNameAndVersion: () => habitica },
  });
  const items = input.map(json => ({ json }));
  const data = { main: [items] };
  const router = new RoutingNode(workflow, node, items, null, { timezone: 'UTC' }, 'manual');
  const [result] = await router.runNode(data, 0, habitica, { node, data }, {
    getExecuteFunctions,
    getExecuteSingleFunctions(...args) {
      const context = getExecuteSingleFunctions(...args);
      context.helpers.httpRequestWithAuthentication = async (credential, request) => {
        assert.equal(credential, 'habiticaApi');
        requests.push(request);
        return { statusCode: 201, body: { success: true, data: { id: 'created', ...request.body } } };
      };
      return context;
    },
  }, { data: credentials });
  return { requests, result };
}

function createRequest(body, baseURL = cloud) {
  return {
    method: 'POST', baseURL, url: 'tasks/user', qs: {}, body,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    returnFullResponse: true,
  };
}

// Recorded against 1.9.0, including parameters omitted by n8n on export.
const date = '2026-10-11T20:00:00.000Z';
const legacy = [
  [{}, { type: 'habit', up: false, down: false }],
  [
    { type: 'daily', optionalFieldsDaily: { everyX: 2, startDate: date, streak: 0 } },
    { type: 'daily', frequency: 'weekly', everyX: 2, startDate: date, streak: 0 },
  ],
  [
    {
      type: 'todo', optionalFieldsTodo: { dueDate: date },
      optionalFields: { notes: 'Memo', difficulty: '1.5', attribute: 'int', alias: 'from-n8n' },
    },
    { type: 'todo', date, notes: 'Memo', priority: '1.5', attribute: 'int', alias: 'from-n8n' },
  ],
  [{ type: 'reward', value: 15 }, { type: 'reward', value: 15 }],
];

for (const [parameters, fields] of legacy) {
  const original = { operation: 'createTask', text: '={{ $json.caption }}', ...parameters };
  const body = { text: 'Read', ...fields };
  const input = [{ caption: 'Read' }];

  test(`1.9.0: ${fields.type} keeps the original POST and output without tags`, async () => {
    const { requests, result } = await run(original, { input });
    assert.deepEqual(requests, [createRequest(body)]);
    assert.deepEqual(result, [{ json: { id: 'created', ...body } }]);
  });

  test(`${fields.type}: selecting tags changes only the tags property`, async () => {
    const optionalFields = { ...original.optionalFields, tags: [first, second] };
    const { requests } = await run({ ...original, optionalFields }, { input });
    assert.deepEqual(requests, [createRequest({ ...body, tags: [first, second] })]);
  });
}

test('1.9.0: a workflow without resource or operation still reads tasks', async () => {
  assert.equal(habitica.description.version, 1);
  const { requests } = await run({ filters: {} });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].url, 'tasks/user');
});

const todo = { resource: 'task', operation: 'createTask', type: 'todo', text: 'Read' };

test('empty selection and an empty array expression both omit tags', async () => {
  const original = await run(todo);
  for (const tags of [[], '={{ $json.tags }}']) {
    const actual = await run({ ...todo, optionalFields: { tags } }, { input: [{ tags: [] }] });
    assert.deepEqual(actual, original);
  }
});

test('an expression returns independent tag IDs per item without a lookup', async () => {
  const optionalFields = { tags: '={{ $json.tags }}' };
  const input = [{ tags: [first, second, first] }, { tags: [] }, { tags: [second] }];
  const { requests, result } = await run({ ...todo, optionalFields }, { input });
  assert.deepEqual(requests, [
    createRequest({ type: 'todo', text: 'Read', tags: [first, second] }),
    createRequest({ type: 'todo', text: 'Read' }),
    createRequest({ type: 'todo', text: 'Read', tags: [second] }),
  ]);
  assert.deepEqual(result.map(item => item.json.tags), [[first, second], undefined, [second]]);
});

test('extracting IDs from tag objects works on a self-hosted server', async () => {
  const optionalFields = { tags: '={{ $json.tags.pluck("id") }}' };
  const input = [{ tags: [{ id: first }, { id: second }] }];
  const credentials = { useSelfHosted: true, apiBaseUrl: custom };
  const { requests } = await run({ ...todo, optionalFields }, { input, credentials });
  assert.deepEqual(requests, [createRequest({ type: 'todo', text: 'Read', tags: [first, second] }, custom)]);
});

test('invalid tag values fail before sending the task', async () => {
  for (const tags of ['Work', [first, 'Work'], [{ id: first }], [first + 'x']]) {
    const requests = [];
    const optionalFields = { tags: '={{ $json.tags }}' };
    await assert.rejects(run({ ...todo, optionalFields }, { input: [{ tags }], requests }), /tag.*UUID/i);
    assert.equal(requests.length, 0);
  }
});

test('an expression can select a single tag or skip tags conditionally', async () => {
  const optionalFields = { tags: '={{ $json.id ? [$json.id] : [] }}' };
  const { requests } = await run({ ...todo, optionalFields }, { input: [{ id: first }, {}] });
  assert.deepEqual(requests, [
    createRequest({ type: 'todo', text: 'Read', tags: [first] }),
    createRequest({ type: 'todo', text: 'Read' }),
  ]);
});

test('the editor loads existing tags using the selected credentials and stores IDs', async () => {
  const collection = habitica.description.properties.find(field =>
    field.name === 'optionalFields' && field.displayOptions.show.operation.includes('createTask'),
  );
  const field = collection.options.find(option => option.name === 'tags');
  assert.equal(field.type, 'multiOptions');
  assert.deepEqual(field.default, []);
  assert.ok(!field.noDataExpression && !field.required);
  const load = habitica.methods.loadOptions[field.typeOptions.loadOptionsMethod];
  for (const baseURL of [cloud, custom]) {
    const context = {
      logger: { debug() {}, error() {} },
      async getCredentials(type) {
        assert.equal(type, 'habiticaApi');
        return { useSelfHosted: baseURL === custom, apiBaseUrl: custom };
      },
      helpers: {
        async httpRequestWithAuthentication(type, options) {
          assert.equal(type, 'habiticaApi');
          assert.equal(options.method, 'GET');
          assert.equal(options.url, baseURL + 'tags');
          return { success: true, data: [{ id: first, name: 'Work' }, { id: second, name: 'Work' }] };
        },
      },
    };
    const options = await load.call(context);
    assert.deepEqual(options.map(option => option.value), [first, second]);
    assert.notEqual(options[0].name, options[1].name);
    assert.ok(options.every(option => option.name.includes('Work')));
  }
});
