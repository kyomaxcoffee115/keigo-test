import { createRouter, createWebHistory } from 'vue-router'

import AppsView from '@/views/AppsView.vue'
import ItemsView from '@/views/ItemsView.vue'
import LocationsView from '@/views/LocationsView.vue'
import RegisterView from '@/views/RegisterView.vue'
import LoginView from '@/views/LoginView.vue'
import SignupView from '@/views/SignupView.vue'
import PasswordView from '@/views/PasswordView.vue'
import OperationsView from '@/views/OperationsView.vue'
import { authState, loadSession } from '@/services/authService'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { title: 'ログイン', theme: 'suite', public: true },
    },
    {
      path: '/signup',
      name: 'signup',
      component: SignupView,
      meta: { title: '利用申請', theme: 'suite', public: true },
    },
    {
      path: '/password',
      name: 'password',
      component: PasswordView,
      meta: { title: 'パスワード変更', theme: 'suite' },
    },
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
      path: '/operations/:page(dashboard|inventory|stocktakes|purchases|csv|admin|audit|backups)',
      name: 'operations',
      component: OperationsView,
      meta: { title: '業務アプリ', theme: 'suite' },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  if (!authState.loaded) await loadSession()
  if (to.meta.public) return true
  if (!authState.user) return { name: 'login', query: { redirect: to.fullPath } }
  if (authState.user.must_change_password && to.name !== 'password') return { name: 'password' }
  if (
    ['admin', 'audit', 'backups'].includes(String(to.params.page)) &&
    authState.user.role !== 'admin'
  )
    return { name: 'apps' }
  return true
})

router.afterEach((to) => {
  document.title = `${String(to.meta.title ?? 'シネ求管理システム')} | シネ求管理システム`
})

export default router
