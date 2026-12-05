const base = (process.env.SMOKE_BASE_URL ?? 'http://localhost:8080').replace(
  /\/$/,
  '',
);
const email = process.env.SMOKE_EMAIL;
const password = process.env.SMOKE_PASSWORD;

if (!email || !password) {
  console.error('请设置 SMOKE_EMAIL 和 SMOKE_PASSWORD 环境变量');
  process.exit(2);
}

const failures = [];
const passes = [];

function check(name, condition, detail = '') {
  if (condition) {
    passes.push(`${name}${detail ? `：${detail}` : ''}`);
  } else {
    failures.push(`${name}${detail ? `：${detail}` : ''}`);
  }
}

async function request(path, options = {}) {
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { response, body };
}

const health = await request('/api/health').catch((error) => ({ error }));
check('健康检查', health.response?.ok === true);

const login = await request('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
}).catch((error) => ({ error }));
const token = login.body?.accessToken;
check('管理员登录', Boolean(token));
if (!token) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const headers = { Authorization: `Bearer ${token}` };
const studies = await request('/api/studies', { headers });
check(
  '研究项目接口',
  Array.isArray(studies.body) && studies.body.length > 0,
  `数量 ${Array.isArray(studies.body) ? studies.body.length : 0}`,
);

const templates = await request('/api/templates', { headers });
const templateList = Array.isArray(templates.body) ? templates.body : [];
const published = templateList.find((item) => item.status === 'published');
check('已发布模板', Boolean(published), published?.name ?? '缺失');

const subjects = await request('/api/subjects?pageSize=200', { headers });
const subjectList = subjects.body?.items ?? [];
check('受试者列表', subjectList.length > 0, `数量 ${subjectList.length}`);
check(
  '研究项目名称无乱码',
  subjectList.every((item) => !String(item.studyName ?? '').includes('?')),
);

const submissions = published
  ? await request(`/api/submissions?templateId=${published.id}`, { headers })
  : null;
check(
  '数据管理接口',
  Array.isArray(submissions?.body?.items),
  `数量 ${submissions?.body?.items?.length ?? 0}`,
);

const dynamic = published
  ? await request(
      `/api/subjects/dynamic-table?templateId=${published.id}&stage=admission`,
      { headers },
    )
  : null;
check(
  '动态数据视图',
  (dynamic?.body?.columns?.length ?? 0) > 0 &&
    (dynamic?.body?.rows?.length ?? 0) > 0,
  `列 ${dynamic?.body?.columns?.length ?? 0}，行 ${dynamic?.body?.rows?.length ?? 0}`,
);

for (const item of passes) {
  console.log(`PASS ${item}`);
}
for (const item of failures) {
  console.error(`FAIL ${item}`);
}
console.log(`\n${passes.length} 项通过，${failures.length} 项失败`);
process.exit(failures.length ? 1 : 0);
