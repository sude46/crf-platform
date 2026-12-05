import { createRouter, createWebHistory } from 'vue-router';
import { TOKEN_KEY } from '@/api/http';
import AppLayout from '@/components/AppLayout.vue';
import DesignerView from '@/views/DesignerView.vue';
import HomeView from '@/views/HomeView.vue';
import LoginView from '@/views/LoginView.vue';
import TemplatesView from '@/views/TemplatesView.vue';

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
          meta: { title: '系统概览', subtitle: '临床研究表单平台' },
        },
        {
          path: 'templates',
          name: 'templates',
          component: TemplatesView,
          meta: { title: '表单模板', subtitle: '创建模板、配置字段与发布版本' },
        },
      ],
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

router.beforeEach((to) => {
  const hasToken = Boolean(localStorage.getItem(TOKEN_KEY));
  if (!to.meta.public && !hasToken) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
  if (to.path === '/login' && hasToken) {
    return { path: '/' };
  }
  return true;
});

export default router;
