import { createApp, ref } from "vue";
import { createRouter, createWebHistory } from "vue-router";
import App from "./App.vue";
import Auth from "./Auth.vue";
import Chat from "./Chat.vue";
import { i18n } from "./i18n";
import { api, type User } from "./api";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/800.css";
import "./style.css";
export const user = ref<User | null>(null);
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/chat" },
    { path: "/chat", component: Chat },
    { path: "/register", component: Auth },
    { path: "/login", component: Auth },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});
const bootstrap = api
  .me()
  .then((u) => {
    user.value = u;
  })
  .catch((err: Error) => {
    if (err.message !== "unauthenticated") initError.value = true;
  });
export const initError = ref(false);
router.beforeEach(async (to) => {
  await bootstrap;
  if (initError.value) return;
  if (to.path === "/chat" && !user.value) return "/register";
  if (to.path !== "/chat" && user.value) return "/chat";
});
window.addEventListener("session-expired", () => {
  user.value = null;
  void router.replace("/login");
});
createApp(App).use(i18n).use(router).mount("#app");
