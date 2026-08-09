import { createRouter, createWebHistory } from 'vue-router'

import AppsView from '@/views/AppsView.vue'
import ItemsView from '@/views/ItemsView.vue'
import LocationsView from '@/views/LocationsView.vue'
import PlannedAppView from '@/views/PlannedAppView.vue'
import RegisterView from '@/views/RegisterView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      alias: '/apps',
      name: 'apps',
      component: AppsView,
      meta: { title: 'アプリ一覧', theme: 'suite' },
    },
    {
      path: '/items',
      name: 'items',
      component: ItemsView,
      meta: { title: '品目一覧', theme: 'items' },
    },
    {
      path: '/register',
      name: 'register',
      component: RegisterView,
      meta: { title: '品目登録', theme: 'items' },
    },
    {
      path: '/locations',
      name: 'locations',
      component: LocationsView,
      meta: { title: '場所管理', theme: 'locations' },
    },
    {
      path: '/apps/:appCode(move|count|order)',
      name: 'planned-app',
      component: PlannedAppView,
      meta: { title: '準備中のアプリ', theme: 'suite' },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  document.title = `${String(to.meta.title ?? 'シネ求管理システム')} | シネ求管理システム`
})

export default router
