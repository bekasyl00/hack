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
const attempted = ref(false);
const emailInput = ref<HTMLInputElement>();
const passwordInput = ref<HTMLInputElement>();
const emailIssue = computed(() => {
  if (!email.value) return "emailRequired";
  return emailInput.value?.validity.typeMismatch ? "emailInvalid" : "";
});
const passwordIssue = computed(() => {
  if (!password.value) return "passwordRequired";
  return register.value && password.value.length < 8 ? "passwordHint" : "";
});
async function submit() {
  if (busy.value) return;
  attempted.value = true;
  if (emailIssue.value || passwordIssue.value) {
    (emailIssue.value ? emailInput : passwordInput).value?.focus();
    return;
  }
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
        <form novalidate @input="error = ''" @submit.prevent="submit">
          <label for="email">{{ t("email") }}</label>
          <div class="input">
            <Mail /><input
              id="email"
              ref="emailInput"
              :aria-invalid="attempted && !!emailIssue"
              :aria-describedby="
                attempted && emailIssue ? 'email-error' : undefined
              "
              v-model.trim="email"
              type="email"
              autocomplete="email"
              required
              placeholder="name@example.com"
            />
          </div>
          <p v-if="attempted && emailIssue" id="email-error" role="alert">
            {{ t(emailIssue) }}
          </p>
          <label for="password">{{ t("password") }}</label>
          <div class="input">
            <LockKeyhole /><input
              id="password"
              ref="passwordInput"
              :aria-invalid="attempted && !!passwordIssue"
              :aria-describedby="
                attempted && passwordIssue ? 'password-error' : undefined
              "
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
          <p v-if="attempted && passwordIssue" id="password-error" role="alert">
            {{ t(passwordIssue) }}
          </p>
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
