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
const warnings = [];

function check(name, condition, detail = '') {
  if (condition) {
    passes.push(`${name}${detail ? `：${detail}` : ''}`);
  } else {
    failures.push(`${name}${detail ? `：${detail}` : ''}`);
  }
}

function collectGarbled(value, path, hits) {
  if (value === null || value === undefined) {
    return;
  }
  if (typeof value === 'string') {
    if (/\?{2,}/.test(value) || value.includes('\uFFFD')) {
      hits.push(`${path}=${value}`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectGarbled(item, `${path}[${index}]`, hits));
    return;
  }
  if (typeof value === 'object') {
    Object.keys(value).forEach((key) =>
      collectGarbled(value[key], path ? `${path}.${key}` : key, hits),
    );
  }
}

function checkEncoding(name, payload) {
  const hits = [];
  collectGarbled(payload, name, hits);
  check(`${name}编码检查`, hits.length === 0, hits.slice(0, 3).join('；'));
  return hits;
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

checkEncoding('研究项目数据', studies.body);
checkEncoding('模板数据', templates.body);
checkEncoding('受试者数据', subjects.body);
checkEncoding('提交数据', submissions?.body);
checkEncoding('动态视图数据', dynamic?.body);

let auditGarbled = 0;
for (const subject of subjectList) {
  const deviations = await request(
    `/api/deviations?subjectId=${subject.id}`,
    { headers },
  );
  checkEncoding(`${subject.subjectNo}方案偏离`, deviations.body);

  const adverseEvents = await request(
    `/api/adverse-events?subjectId=${subject.id}`,
    { headers },
  );
  checkEncoding(`${subject.subjectNo}不良事件`, adverseEvents.body);

  const audit = await request(
    `/api/audit?subjectId=${subject.id}&pageSize=200`,
    { headers },
  );
  const hits = [];
  collectGarbled(audit.body, `${subject.subjectNo}审计`, hits);
  auditGarbled += hits.length;
}

if (auditGarbled > 0) {
  warnings.push(
    `历史审计中存在 ${auditGarbled} 处编码异常旧值（审计按设计只读，未计入失败）`,
  );
}

for (const item of passes) {
  console.log(`PASS ${item}`);
}
for (const item of warnings) {
  console.warn(`WARN ${item}`);
}
for (const item of failures) {
  console.error(`FAIL ${item}`);
}
console.log(`\n${passes.length} 项通过，${failures.length} 项失败`);
process.exit(failures.length ? 1 : 0);
