import { createRouter, createWebHistory } from 'vue-router'

import ItemsView from '@/views/ItemsView.vue'
import RegisterView from '@/views/RegisterView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      alias: '/items',
      name: 'items',
      component: ItemsView,
      meta: { title: '品目一覧' },
    },
    {
      path: '/register',
      name: 'register',
      component: RegisterView,
      meta: { title: '品目登録' },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  document.title = `${String(to.meta.title ?? '品目マスタ管理')} | 品目マスタ管理`
})

export default router
