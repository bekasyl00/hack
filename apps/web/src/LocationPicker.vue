<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed } from "vue";
import { useI18n } from "vue-i18n";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { X, LocateFixed, MapPin } from "@lucide/vue";
import type { Point } from "./api";
const props = defineProps<{ point: Point | null }>(),
  emit = defineEmits<{ close: []; select: [Point] }>();
const { t } = useI18n(),
  dialog = ref<HTMLDialogElement>(),
  surface = ref<HTMLElement>();
const lat = ref<number | string>(props.point?.lat ?? ""),
  lng = ref<number | string>(props.point?.lng ?? "");
const valid = computed(
  () =>
    lat.value !== "" &&
    lng.value !== "" &&
    Number.isFinite(+lat.value) &&
    Number.isFinite(+lng.value) &&
    Math.abs(+lat.value) <= 90 &&
    Math.abs(+lng.value) <= 180,
);
const denied = ref(false),
  locating = ref(false);
let map: L.Map | undefined,
  marker: L.CircleMarker | undefined,
  active = true;
function mark(p: Point, center = false) {
  if (!map) return;
  marker?.remove();
  marker = L.circleMarker([p.lat, p.lng], {
    radius: 9,
    color: "#fff",
    weight: 3,
    fillColor: "#554386",
    fillOpacity: 1,
  }).addTo(map);
  if (center) map.setView([p.lat, p.lng], 14);
}
function pick(p: Point, center = false) {
  lat.value = +p.lat.toFixed(5);
  lng.value = +p.lng.toFixed(5);
  mark(p, center);
}
function locate() {
  if (!navigator.geolocation) {
    denied.value = true;
    return;
  }
  denied.value = false;
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (!active) return;
      locating.value = false;
      pick({ lat: pos.coords.latitude, lng: pos.coords.longitude }, true);
    },
    () => {
      if (active) {
        locating.value = false;
        denied.value = true;
      }
    },
    { timeout: 8000 },
  );
}
onMounted(() => {
  dialog.value!.showModal();
  map = L.map(surface.value!, { zoomControl: false }).setView(
    props.point ? [props.point.lat, props.point.lng] : [51.13, 71.43],
    12,
  );
  L.control
    .zoom({ zoomInTitle: t("zoomIn"), zoomOutTitle: t("zoomOut") })
    .addTo(map);
  L.tileLayer(
    import.meta.env.VITE_TILE_URL ||
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
      attribution:
        import.meta.env.VITE_TILE_ATTRIBUTION ||
        '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  ).addTo(map);
  map.on("click", (e) => pick(e.latlng));
  if (props.point) mark(props.point);
});
onBeforeUnmount(() => {
  active = false;
  map?.remove();
});
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="map-heading"
    @cancel.prevent="emit('close')"
  >
    <div class="dialog-head">
      <h2 id="map-heading">{{ t("map") }}</h2>
      <button class="icon" @click="emit('close')" :aria-label="t('close')">
        <X />
      </button>
    </div>
    <p class="muted">{{ t("mapHelp") }}</p>
    <div ref="surface" class="map"></div>
    <button class="chip" @click="locate" :disabled="locating">
      <LocateFixed />{{ t(locating ? "working" : "geo") }}
    </button>
    <p v-if="denied" role="status">{{ t("geoError") }}</p>
    <form @submit.prevent="valid && emit('select', { lat: +lat, lng: +lng })">
      <div class="coords">
        <label
          >{{ t("lat")
          }}<input
            v-model="lat"
            type="number"
            step="any"
            min="-90"
            max="90"
            required
            @change="valid && mark({ lat: +lat, lng: +lng }, true)" /></label
        ><label
          >{{ t("lng")
          }}<input
            v-model="lng"
            type="number"
            step="any"
            min="-180"
            max="180"
            required
            @change="valid && mark({ lat: +lat, lng: +lng }, true)"
        /></label>
      </div>
      <button class="primary" :disabled="!valid">
        {{ t("attach") }}<MapPin />
      </button>
    </form>
  </dialog>
</template>
