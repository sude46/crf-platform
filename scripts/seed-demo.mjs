const base = (process.env.SEED_BASE_URL ?? 'http://localhost:8080').replace(
  /\/$/,
  '',
);
const email = process.env.SEED_EMAIL ?? 'admin@crf.local';
const password = process.env.SEED_PASSWORD;
const signaturePassword = process.env.SEED_SIGNATURE_PASSWORD ?? password;

if (!password) {
  console.error('请设置 SEED_PASSWORD 环境变量（管理员登录密码）');
  process.exit(2);
}
const targetCount = Number(process.env.SEED_COUNT ?? 10);

const subjects = [
  {
    name: '张明',
    sex: 'male',
    birthDate: '1968-05-12',
    height: 172,
    weight: 68,
    status: 'enrolled',
    daysAgo: 40,
  },
  {
    name: '李华',
    sex: 'female',
    birthDate: '1979-11-03',
    height: 163,
    weight: 58,
    status: 'enrolled',
    daysAgo: 35,
  },
  {
    name: '王芳',
    sex: 'female',
    birthDate: '1988-02-19',
    height: 160,
    weight: 54,
    status: 'screening',
    daysAgo: 2,
  },
  {
    name: '刘伟',
    sex: 'male',
    birthDate: '1972-08-25',
    height: 175,
    weight: 76,
    status: 'enrolled',
    daysAgo: 30,
  },
  {
    name: '陈静',
    sex: 'female',
    birthDate: '1965-04-08',
    height: 158,
    weight: 61,
    status: 'completed',
    daysAgo: 55,
  },
  {
    name: '杨帆',
    sex: 'male',
    birthDate: '1958-12-14',
    height: 170,
    weight: 72,
    status: 'screen_failed',
    daysAgo: 5,
    screenFailureReason: '合并严重胆道感染，不符合排除标准',
  },
  {
    name: '赵磊',
    sex: 'male',
    birthDate: '1983-07-21',
    height: 178,
    weight: 82,
    status: 'withdrawn',
    daysAgo: 45,
  },
  {
    name: '周敏',
    sex: 'female',
    birthDate: '1975-09-30',
    height: 165,
    weight: 63,
    status: 'enrolled',
    daysAgo: 26,
  },
  {
    name: '吴昊',
    sex: 'male',
    birthDate: '1990-01-16',
    height: 180,
    weight: 78,
    status: 'screening',
    daysAgo: 1,
  },
  {
    name: '郑婷',
    sex: 'female',
    birthDate: '1986-06-11',
    height: 162,
    weight: 56,
    status: 'enrolled',
    daysAgo: 20,
  },
];

function dateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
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

function authHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json; charset=utf-8',
  };
}

function fail(message) {
  console.error(`FAIL ${message}`);
  process.exitCode = 1;
}

const login = await request('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ email, password }),
});
const token = login.body?.accessToken;
if (!token) {
  console.error('登录失败，请检查 SEED_EMAIL / SEED_PASSWORD');
  process.exit(1);
}
const headers = authHeaders(token);

const studiesResult = await request('/api/studies', { headers });
const studyList = Array.isArray(studiesResult.body) ? studiesResult.body : [];
const study = studyList[0];
if (!study) {
  console.error('没有研究项目，请先创建研究项目');
  process.exit(1);
}
if (study.dataLocked) {
  console.error(`研究项目 ${study.name} 已锁定，请先解锁`);
  process.exit(1);
}

const templatesResult = await request('/api/templates', { headers });
const templateList = Array.isArray(templatesResult.body)
  ? templatesResult.body
  : [];
const template = templateList.find((item) => item.status === 'published');
if (!template) {
  console.error('没有已发布模板，请先发布模板');
  process.exit(1);
}

const criteriaResults = [
  { criterionId: 'inclusion-0', passed: true },
  { criterionId: 'inclusion-1', passed: true },
  { criterionId: 'exclusion-0', passed: true },
];

const subjectsResult = await request('/api/subjects?pageSize=200', { headers });
const existing = subjectsResult.body?.items ?? [];
const byName = new Map(existing.map((item) => [item.name, item]));

const renamed = byName.get('导入验证');
if (renamed && !byName.has('李华')) {
  const update = await request(`/api/subjects/${renamed.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ name: '李华' }),
  });
  if (!update.response.ok) {
    fail(`重命名导入验证失败：${JSON.stringify(update.body)}`);
  } else {
    byName.delete('导入验证');
    byName.set('李华', { ...renamed, name: '李华' });
    console.log('UPDATE 导入验证 -> 李华');
  }
}

async function ensureSubject(profile, index) {
  const screeningDate = dateOffset(profile.daysAgo);
  const enrollmentDate =
    profile.status === 'enrolled' ||
    profile.status === 'completed' ||
    profile.status === 'withdrawn'
      ? dateOffset(Math.max(0, profile.daysAgo - 3))
      : '';
  const current = byName.get(profile.name);
  if (current) {
    if (current.status !== profile.status) {
      const currentEnrollmentDate = current.screeningDate || enrollmentDate;
      const updated = await request(`/api/subjects/${current.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          status: profile.status,
          ...(currentEnrollmentDate
            ? { enrollmentDate: currentEnrollmentDate }
            : {}),
        }),
      });
      if (!updated.response.ok) {
        fail(
          `更新受试者 ${profile.name} 状态失败：${JSON.stringify(updated.body)}`,
        );
        return current;
      }
      console.log(
        `UPDATE ${current.subjectNo} ${profile.name} ${current.status} -> ${profile.status}`,
      );
      return updated.body;
    }
    return current;
  }

  const failed = profile.status === 'screen_failed';
  const payload = {
    name: profile.name,
    sex: profile.sex,
    birthDate: profile.birthDate,
    phone: `138${String(10000000 + index * 137).slice(0, 8)}`,
    status: profile.status,
    studyId: study.id,
    templateId: template.id,
    screeningDate,
    ...(enrollmentDate ? { enrollmentDate } : {}),
    note: '演示数据',
    criteriaResults: failed
      ? criteriaResults.map((item) =>
          item.criterionId === 'exclusion-0'
            ? { ...item, passed: false }
            : item,
        )
      : criteriaResults,
    screenFailureReason: profile.screenFailureReason ?? '',
  };
  const result = await request('/api/subjects', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!result.response.ok) {
    fail(
      `创建受试者 ${profile.name} 失败：${JSON.stringify(result.body)}`,
    );
    return null;
  }
  console.log(`CREATE ${result.body.subjectNo} ${profile.name}`);
  return result.body;
}

for (let index = 0; index < subjects.length; index += 1) {
  const subject = await ensureSubject(subjects[index], index);
  if (subject) {
    byName.set(subject.name, subject);
  }
}

const allSubjects = [...byName.values()].slice(0, targetCount);

function admissionData(profile, victimName) {
  return {
    demographics: {
      name: victimName,
      sex: profile.sex === 'female' ? 2 : 1,
      ...(profile.sex === 'female' ? { pregnancy: 0 } : {}),
      birthDate: profile.birthDate,
      height: profile.height,
      weight: profile.weight,
    },
    medicalHistory: {
      hypertension: 0,
      diabetes: 0,
      tumor: 0,
    },
  };
}

function preopData(profile) {
  return {
    bloodTest: {
      checked: 1,
      checkDate: dateOffset(Math.max(0, profile.daysAgo - 4)),
      wbc: 5.8,
      rbc: 4.5,
      hb: profile.sex === 'female' ? 126 : 142,
      plt: 210,
    },
  };
}

async function saveAndSubmit(subject, profile, stage, data, submit) {
  const current = await request(
    `/api/submissions?subjectId=${subject.id}&stage=${stage}&pageSize=10`,
    { headers },
  );
  const currentItems = current.body?.items ?? [];
  if (currentItems.some((item) => item.status === 'submitted')) {
    console.log(`SKIP ${subject.subjectNo} ${stage} 已提交`);
    return;
  }

  const save = await request('/api/submissions', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ subjectId: subject.id, stage, data }),
  });
  if (!save.response.ok) {
    fail(
      `${subject.subjectNo} ${stage} 保存失败：${JSON.stringify(save.body)}`,
    );
    return;
  }

  if (!submit) {
    console.log(`DRAFT ${subject.subjectNo} ${stage}`);
    return;
  }

  const submitted = await request(`/api/submissions/${save.body.id}/submit`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ password: signaturePassword }),
  });
  if (!submitted.response.ok) {
    fail(
      `${subject.subjectNo} ${stage} 提交失败：${JSON.stringify(submitted.body)}`,
    );
    return;
  }
  console.log(`SUBMIT ${subject.subjectNo} ${stage}`);
}

for (const subject of allSubjects) {
  const profile = subjects.find((item) => item.name === subject.name);
  if (!profile) {
    continue;
  }
  if (profile.status === 'screening' || profile.status === 'screen_failed') {
    continue;
  }

  await saveAndSubmit(
    subject,
    profile,
    'admission',
    admissionData(profile, subject.name),
    profile.status === 'enrolled' || profile.status === 'completed',
  );

  if (profile.status === 'enrolled' || profile.status === 'completed') {
    await saveAndSubmit(
      subject,
      profile,
      'preop',
      preopData(profile),
      profile.status === 'completed',
    );
  }

  if (profile.status === 'completed') {
    await saveAndSubmit(
      subject,
      profile,
      'postop',
      {
        complications: {
          type: 'pancreatitis',
          occurredAt: dateOffset(Math.max(0, profile.daysAgo - 8)),
          severity: 'mild',
        },
      },
      false,
    );
  }
}

async function ensureDeviation(subject, type, description, action, resolve) {
  const list = await request(`/api/deviations?subjectId=${subject.id}`, {
    headers,
  });
  const items = Array.isArray(list.body) ? list.body : [];
  if (items.some((item) => item.description === description)) {
    return;
  }
  const created = await request('/api/deviations', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      subjectId: subject.id,
      type,
      occurredAt: dateOffset(10),
      description,
      action,
    }),
  });
  if (!created.response.ok) {
    fail(`创建偏离失败：${JSON.stringify(created.body)}`);
    return;
  }
  console.log(`DEVIATION ${subject.subjectNo} ${description}`);
  if (resolve) {
    const handled = await request(`/api/deviations/${created.body.id}/resolve`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ handleNote: '已联系研究者补充说明并完成记录' }),
    });
    if (!handled.response.ok) {
      fail(`处理偏离失败：${JSON.stringify(handled.body)}`);
    }
  }
}

const liu = byName.get('刘伟');
const zhou = byName.get('周敏');
if (liu) {
  await ensureDeviation(
    liu,
    'visit_window',
    '第 2 次访视超窗 3 天，因受试者交通原因延迟',
    '已联系受试者并安排补访，研究者已记录原因',
    true,
  );
}
if (zhou) {
  await ensureDeviation(
    zhou,
    'prohibited_medication',
    '受试者自行服用了方案禁止的活血化瘀中成药',
    '已停药并加强用药宣教',
    false,
  );
}

async function ensureAdverseEvent(subject, payload) {
  const list = await request(
    `/api/adverse-events?subjectId=${subject.id}`,
    { headers },
  );
  const items = Array.isArray(list.body) ? list.body : [];
  if (items.some((item) => item.term === payload.term)) {
    return;
  }
  const created = await request('/api/adverse-events', {
    method: 'POST',
    headers,
    body: JSON.stringify({ subjectId: subject.id, ...payload }),
  });
  if (!created.response.ok) {
    fail(`创建不良事件失败：${JSON.stringify(created.body)}`);
    return;
  }
  console.log(`AE ${subject.subjectNo} ${payload.term}`);
}

const chen = byName.get('陈静');
if (chen) {
  await ensureAdverseEvent(chen, {
    term: '术后胰腺炎',
    startDate: dateOffset(12),
    endDate: dateOffset(6),
    severity: 'moderate',
    serious: true,
    relation: 'possible',
    treatment: '禁食、补液、抑制胰酶分泌，住院观察',
    outcome: 'recovered',
    reportStatus: 'reported',
    reportNote: 'SAE-2026-001，已上报申办方',
  });
}
if (zhou) {
  await ensureAdverseEvent(zhou, {
    term: '轻度恶心',
    startDate: dateOffset(3),
    severity: 'mild',
    serious: false,
    relation: 'unlikely',
    treatment: '对症观察，未停药',
    outcome: 'ongoing',
    reportStatus: 'not_reported',
  });
}

const finalSubjects = await request('/api/subjects?pageSize=200', { headers });
const finalList = finalSubjects.body?.items ?? [];
console.log(
  `DONE 受试者 ${finalList.length} 名，项目 ${study.name}，模板 ${template.name}`,
);
