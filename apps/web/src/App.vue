<script setup lang="ts">
import { watch, watchEffect } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { Globe, ChevronDown } from "@lucide/vue";
import { languages, type Locale } from "./i18n";
import { initError } from "./main";
import { scenario } from "./scenario";
const { locale, t } = useI18n();
watch(
  locale,
  (l) => {
    document.documentElement.lang = l;
    localStorage.setItem("everyday.language", l);
  },
  { immediate: true },
);
const route = useRoute();
watchEffect(() => {
  const page =
    route.path === "/login"
      ? "login"
      : route.path === "/register"
        ? "register"
        : "chat";
  document.title = t(page) + " · " + scenario.name;
});
const reload = () => window.location.reload();
</script>
<template>
  <header>
    <div class="brand">
      <img src="/mark.svg" alt="" />{{ scenario.name.toLowerCase() }}<b>.</b>
    </div>
    <label class="language"
      ><Globe /><span>{{ languages[locale as Locale] }}</span
      ><ChevronDown /><select v-model="locale" :aria-label="t('lang')">
        <option
          v-for="(name, code) in languages"
          :key="code"
          :lang="code"
          :value="code"
        >
          {{ name }}
        </option>
      </select></label
    >
  </header>
  <main v-if="initError" class="center">
    <p role="alert">{{ t("unavailable") }}</p>
    <button @click="reload">{{ t("retry") }}</button>
  </main>
  <RouterView v-else :key="$route.path" />
</template>
