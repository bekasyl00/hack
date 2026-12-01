<script setup lang="ts">
import { ref, computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  ArrowUpRight,
  Eye,
  EyeOff,
  MapPin,
  Compass,
  ArrowRight,
  Mail,
  LockKeyhole,
} from "@lucide/vue";
import { api, demo, errorKey } from "./api";
import { user } from "./main";
const route = useRoute(),
  router = useRouter(),
  { t } = useI18n();
const register = computed(() => route.path === "/register");
const email = ref(""),
  password = ref(""),
  visible = ref(false),
  busy = ref(false),
  error = ref("");
async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    user.value = await api.auth(register.value ? "register" : "login", {
      email: email.value,
      password: password.value,
    });
    await router.replace("/chat");
  } catch (e) {
    error.value = errorKey(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <main class="auth">
    <section class="poster" aria-label="Everyday">
      <div class="poster-top">
        <span><Compass />{{ t("field") }}</span>
      </div>
      <div class="poster-bottom">
        <div class="photo-title">everyday<span>.</span></div>
        <div class="caption"><MapPin />{{ t("photo") }}</div>
      </div>
    </section>
    <section class="auth-form">
      <div class="auth-inner">
        <div class="auth-symbol"><Compass /></div>
        <h1>{{ t(register ? "authTitle" : "loginTitle") }}</h1>
        <p class="muted">{{ t(register ? "intro" : "loginIntro") }}</p>
        <form @submit.prevent="submit">
          <label for="email">{{ t("email") }}</label>
          <div class="input">
            <Mail /><input
              id="email"
              v-model.trim="email"
              type="email"
              autocomplete="email"
              required
              placeholder="name@example.com"
            />
          </div>
          <label for="password">{{ t("password") }}</label>
          <div class="input">
            <LockKeyhole /><input
              id="password"
              v-model="password"
              :type="visible ? 'text' : 'password'"
              :minlength="register ? 8 : 1"
              :autocomplete="register ? 'new-password' : 'current-password'"
              required
              :placeholder="register ? t('passwordHint') : '••••••••'"
            /><button
              class="icon"
              type="button"
              :aria-label="t(visible ? 'hide' : 'show')"
              @click="visible = !visible"
            >
              <component :is="visible ? EyeOff : Eye" />
            </button>
          </div>
          <p v-if="error" role="alert">{{ t(error) }}</p>
          <button class="primary" :disabled="busy">
            {{ t(busy ? "working" : register ? "register" : "login")
            }}<ArrowRight />
          </button>
        </form>
        <p class="switch">
          {{ t(register ? "already" : "newHere") }}
          <RouterLink :to="register ? '/login' : '/register'"
            >{{ t(register ? "login" : "register") }} <ArrowUpRight
          /></RouterLink>
        </p>
        <small v-if="demo" class="demo"
          ><i />{{ t("demo") }} · {{ t("demoHint") }}</small
        >
      </div>
    </section>
  </main>
</template>
