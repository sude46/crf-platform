import { createRouter, createWebHistory } from 'vue-router';
import AppLayout from '@/components/AppLayout.vue';
import ChangePasswordView from '@/views/ChangePasswordView.vue';
import DataView from '@/views/DataView.vue';
import DesignerView from '@/views/DesignerView.vue';
import EntryView from '@/views/EntryView.vue';
import HomeView from '@/views/HomeView.vue';
import LoginView from '@/views/LoginView.vue';
import QueriesView from '@/views/QueriesView.vue';
import SubjectDetailView from '@/views/SubjectDetailView.vue';
import SubjectsView from '@/views/SubjectsView.vue';
import StudiesView from '@/views/StudiesView.vue';
import TemplatesView from '@/views/TemplatesView.vue';
import UsersView from '@/views/UsersView.vue';
import { useAuthStore } from '@/stores/auth';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { public: true },
    },
    {
      path: '/',
      component: AppLayout,
      children: [
        {
          path: '',
          name: 'home',
          component: HomeView,
          meta: { title: '概览', subtitle: '项目运行情况与最近动态' },
        },
        {
          path: 'studies',
          name: 'studies',
          component: StudiesView,
          meta: { title: '研究项目', subtitle: '维护项目周期与随访计划' },
        },
        {
          path: 'subjects',
          name: 'subjects',
          component: SubjectsView,
          meta: { title: '受试者', subtitle: '管理受试者档案与访视录入' },
        },
        {
          path: 'subjects/:id',
          name: 'subject-detail',
          component: SubjectDetailView,
          meta: { title: '受试者详情', subtitle: '查看访视进度并进入录入' },
        },
        {
          path: 'subjects/:id/stages/:stage',
          name: 'subject-entry',
          component: EntryView,
          meta: { title: '访视录入', subtitle: '按访视阶段填写并提交表单' },
        },
        {
          path: 'data',
          name: 'data',
          component: DataView,
          meta: { title: '数据管理', subtitle: '查看、筛选并导出录入数据' },
        },
        {
          path: 'queries',
          name: 'queries',
          component: QueriesView,
          meta: { title: '数据质疑', subtitle: '跟进待处理质疑并回到受试者核实' },
        },
        {
          path: 'templates',
          name: 'templates',
          component: TemplatesView,
          meta: { title: '表单模板', subtitle: '配置字段并发布表单版本' },
        },
        {
          path: 'users',
          name: 'users',
          component: UsersView,
          meta: { title: '用户与权限', subtitle: '维护账号、角色与启用状态' },
        },
      ],
    },
    {
      path: '/change-password',
      name: 'change-password',
      component: ChangePasswordView,
      meta: { title: '修改密码' },
    },
    {
      path: '/designer/:id',
      name: 'designer',
      component: DesignerView,
      meta: { title: '模板设计' },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (to.meta.public) {
    if (to.path === '/login' && (await auth.ensureAuthenticated())) {
      return { path: '/' };
    }
    return true;
  }

  if (!(await auth.ensureAuthenticated())) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }

  if (auth.user?.mustChangePassword && to.path !== '/change-password') {
    return { path: '/change-password' };
  }
  if (!auth.user?.mustChangePassword && to.path === '/change-password') {
    return { path: '/' };
  }
  return true;
});

export default router;
