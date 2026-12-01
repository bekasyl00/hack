<script setup lang="ts">
import { ref, onMounted, nextTick, defineAsyncComponent } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  ArrowUp,
  ArrowUpRight,
  Compass,
  Mic,
  MapPin,
  X,
  Plus,
  LogOut,
  Volume2,
  Square,
  MessageCircle,
  NotebookPen,
  Footprints,
} from "@lucide/vue";
import { user } from "./main";
import { api, demo, errorKey, type Point, type Message } from "./api";
import type { Locale } from "./i18n";
import { scenario } from "./scenario";
import { useSpeech } from "./speech";
const LocationPicker = defineAsyncComponent(
  () => import("./LocationPicker.vue"),
);
const { locale, t } = useI18n(),
  router = useRouter(),
  account = user.value!;
const key = "everyday.thread." + (demo ? "demo." : "http.") + account.id;
const id = ref(localStorage.getItem(key) || ""),
  messages = ref<Message[]>([]),
  draft = ref(""),
  point = ref<Point | null>(null);
const busy = ref(false),
  loading = ref(false),
  failedHistory = ref(false),
  error = ref(""),
  mapOpen = ref(false),
  input = ref<HTMLTextAreaElement>(),
  log = ref<HTMLElement>();
const { recording, speaking, read, dictate, reset } = useSpeech(
  () => locale.value as Locale,
  (text) => {
    draft.value = [draft.value, text].filter(Boolean).join(" ");
  },
  (s) => {
    error.value = s;
  },
);
async function scroll() {
  await nextTick();
  if (log.value) log.value.scrollTop = log.value.scrollHeight;
}
async function restore() {
  if (!id.value) return;
  loading.value = true;
  failedHistory.value = false;
  error.value = "";
  try {
    messages.value = await api.history(id.value);
    await scroll();
  } catch (e) {
    error.value = errorKey(e);
    failedHistory.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(restore);
function fresh() {
  reset();
  localStorage.removeItem(key);
  id.value = "";
  messages.value = [];
  draft.value = "";
  point.value = null;
  error.value = "";
  failedHistory.value = false;
  input.value?.focus();
}
async function send() {
  const text = draft.value.trim();
  if (
    !text ||
    busy.value ||
    recording.value ||
    loading.value ||
    failedHistory.value
  )
    return;
  busy.value = true;
  error.value = "";
  try {
    const reply = await api.send({
      text,
      locale: locale.value as Locale,
      conversationId: id.value || undefined,
      location: point.value || undefined,
    });
    id.value = reply.conversationId;
    localStorage.setItem(key, id.value);
    messages.value.push(reply.userMessage, reply.assistantMessage);
    draft.value = "";
    point.value = null;
    await scroll();
  } catch (e) {
    error.value = errorKey(e);
  } finally {
    busy.value = false;
    await nextTick();
    input.value?.focus();
  }
}
async function logout() {
  busy.value = true;
  try {
    await api.logout();
    localStorage.removeItem(key);
    user.value = null;
    await router.replace("/login");
  } catch (e) {
    error.value = errorKey(e);
  } finally {
    busy.value = false;
  }
}
function choose(q: string) {
  draft.value = t(q);
  input.value?.focus();
}
function keyboard(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    void send();
  }
}
</script>
<template>
  <main class="workspace">
    <aside>
      <div class="mini-photo">
        <Compass /><strong>{{ t("field") }}</strong>
      </div>
      <button class="new" :disabled="busy || loading" @click="fresh">
        <Plus />{{ t("newChat") }}
      </button>
      <div class="side-bottom">
        <span class="avatar">{{ account.email[0]?.toUpperCase() }}</span
        ><span class="account"
          >{{ account.email
          }}<small>{{ t(demo ? "demo" : "chat") }}</small></span
        ><button
          class="icon"
          :disabled="busy"
          @click="logout"
          :aria-label="t('logout')"
          :title="t('logout')"
        >
          <LogOut />
        </button>
      </div>
    </aside>
    <section class="chat">
      <div class="chat-head">
        <MessageCircle />{{ t("chat")
        }}<span v-if="demo" class="status"><i />{{ t("demo") }}</span>
      </div>
      <div ref="log" class="log" role="log" aria-live="polite">
        <div v-if="loading" class="center">{{ t("working") }}</div>
        <div v-else-if="failedHistory" class="center">
          <button @click="restore">{{ t("retry") }}</button>
        </div>
        <div v-else-if="!messages.length" class="welcome">
          <div class="star"><img src="/mark.svg" alt="" /></div>
          <h1>{{ t("hello") }}</h1>
          <p class="muted">{{ t("start") }}</p>
          <div class="suggestions">
            <button v-for="(q, i) in scenario.prompts" @click="choose(q)">
              <component :is="i ? Footprints : NotebookPen" />{{ t(q)
              }}<ArrowUpRight />
            </button>
          </div>
        </div>
        <article v-for="m in messages" :key="m.id" :class="m.role">
          <small>{{ m.role === "user" ? t("you") : scenario.name }}</small>
          <p>{{ m.text }}</p>
          <button
            v-if="scenario.voice && m.role === 'assistant'"
            class="chip"
            @click="read(m.id, m.text)"
          >
            <component :is="speaking === m.id ? Square : Volume2" />{{
              t(speaking === m.id ? "stop" : "listen")
            }}
          </button>
        </article>
      </div>
      <div class="footer">
        <p v-if="error" role="alert">{{ t(error) }}</p>
        <form class="composer" @submit.prevent="send">
          <button
            v-if="point"
            type="button"
            class="chip"
            :disabled="busy"
            @click="point = null"
            :aria-label="t('remove')"
          >
            <MapPin />{{ point.lat.toFixed(4) }}, {{ point.lng.toFixed(4) }}
            <X />
          </button>
          <textarea
            ref="input"
            v-model="draft"
            :disabled="busy || loading || failedHistory"
            :aria-label="t('write')"
            :placeholder="t('write')"
            rows="2"
            maxlength="4000"
            @keydown="keyboard"
          ></textarea>
          <div class="actions">
            <button
              v-if="scenario.voice"
              type="button"
              class="chip"
              :disabled="busy"
              @click="
                error = '';
                dictate();
              "
            >
              <component :is="recording ? Square : Mic" />{{
                t(recording ? "stop" : "voice")
              }}</button
            ><button
              v-if="scenario.map"
              type="button"
              class="chip"
              :disabled="busy"
              @click="mapOpen = true"
            >
              <MapPin />{{ t("map") }}</button
            ><button
              class="send"
              :disabled="
                busy || loading || failedHistory || recording || !draft.trim()
              "
              :aria-label="t('send')"
            >
              <ArrowUp />
            </button>
          </div>
        </form>
        <small v-if="busy" role="status">{{ t("working") }}</small>
      </div>
    </section>
    <LocationPicker
      v-if="mapOpen"
      :point="point"
      @close="mapOpen = false"
      @select="
        (p) => {
          point = p;
          mapOpen = false;
        }
      "
    />
  </main>
</template>
