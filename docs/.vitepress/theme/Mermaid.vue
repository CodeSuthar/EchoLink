<template>
  <ClientOnly>
    <div :class="props.class">
      <div v-if="loading && !svg" class="mermaid-loading">
        <span class="mermaid-spinner"></span>
        <span class="mermaid-loading-text">Rendering diagram...</span>
      </div>
      <div v-else-if="error" class="mermaid-error">
        <span class="mermaid-error-icon">⚠️</span>
        <span class="mermaid-error-text">Diagram failed to render</span>
      </div>
      <div v-else v-html="svg" class="mermaid-svg-container"></div>
    </div>
  </ClientOnly>
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from "vue";
import mermaid from "mermaid";
import { useData } from "vitepress";

const props = defineProps({
  graph: {
    type: String,
    required: true,
  },
  id: {
    type: String,
    required: true,
  },
  class: {
    type: String,
    required: false,
    default: "mermaid",
  },
});

const { isDark } = useData();
const svg = ref("");
const loading = ref(true);
const error = ref(false);
let mut = null;
let mediaQuery = null;

const lightThemeVariables = {
  darkMode: false,
  background: "#F0FDF4",
  primaryColor: "#F0FDF4",
  primaryBorderColor: "#00D26A",
  primaryTextColor: "#0F172A",
  lineColor: "#00A854",
  secondaryColor: "#DCFCE7",
  tertiaryColor: "#F8FAFC",
  edgeLabelBackground: "#FFFFFF",
  clusterBkg: "#F8FAFC",
  clusterBorder: "#86EFAC",
  mainBkg: "#F0FDF4",
  nodeBorder: "#00D26A",
  nodeTextColor: "#0F172A",
  titleColor: "#0F172A",
  actorBkg: "#F0FDF4",
  actorBorder: "#00D26A",
  actorTextColor: "#0F172A",
  actorLineColor: "#00A854",
  signalColor: "#00A854",
  signalTextColor: "#0F172A",
  labelBoxBkgColor: "#F0FDF4",
  labelBoxBorderColor: "#00D26A",
  labelTextColor: "#0F172A",
  loopTextColor: "#0F172A",
  noteBorderColor: "#CA8A04",
  noteBkgColor: "#FFFDF5",
  noteTextColor: "#422006",
  activationBorderColor: "#00D26A",
  activationBkgColor: "#DCFCE7",
  sequenceNumberColor: "#FFFFFF",
  fontFamily: "var(--vp-font-family-base, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)",
  fontSize: "14px",
};

const darkThemeVariables = {
  darkMode: true,
  background: "#062E1A",
  primaryColor: "#062E1A",
  primaryBorderColor: "#00D26A",
  primaryTextColor: "#F1F5F9",
  lineColor: "#00D26A",
  secondaryColor: "#0B3D23",
  tertiaryColor: "#0F172A",
  edgeLabelBackground: "#071A11",
  clusterBkg: "#071A11",
  clusterBorder: "#00A854",
  mainBkg: "#062E1A",
  nodeBorder: "#00D26A",
  nodeTextColor: "#F1F5F9",
  titleColor: "#F1F5F9",
  actorBkg: "#062E1A",
  actorBorder: "#00D26A",
  actorTextColor: "#F1F5F9",
  actorLineColor: "#00D26A",
  signalColor: "#00D26A",
  signalTextColor: "#F1F5F9",
  labelBoxBkgColor: "#062E1A",
  labelBoxBorderColor: "#00D26A",
  labelTextColor: "#F1F5F9",
  loopTextColor: "#F1F5F9",
  noteBorderColor: "#EAB308",
  noteBkgColor: "#1C1917",
  noteTextColor: "#FEF08A",
  activationBorderColor: "#00D26A",
  activationBkgColor: "#00552B",
  sequenceNumberColor: "#062E1A",
  fontFamily: "var(--vp-font-family-base, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)",
  fontSize: "14px",
};

const renderChart = async () => {
  if (typeof window === "undefined") return;

  const isCurrentlyDark = document.documentElement.classList.contains("dark");
  const cleanId = props.id.replace(/[^a-zA-Z0-9_-]/g, "");
  const uniqueId = `mermaid-${cleanId}-${Math.random().toString(36).slice(2, 8)}`;

  mermaid.initialize({
    securityLevel: "loose",
    startOnLoad: false,
    theme: "base",
    themeVariables: isCurrentlyDark ? darkThemeVariables : lightThemeVariables,
    flowchart: {
      htmlLabels: false,
      useMaxWidth: true,
      curve: "basis",
    },
    sequence: {
      useMaxWidth: true,
      mirrorActors: false,
    },
  });

  try {
    const rawGraph = decodeURIComponent(props.graph).trim();
    if (!rawGraph) return;

    const { svg: svgCode } = await mermaid.render(uniqueId, rawGraph);
    svg.value = svgCode;
    error.value = false;
  } catch (err) {
    console.warn("Mermaid render error:", err);
    error.value = true;
  } finally {
    loading.value = false;
  }
};

watch(isDark, async () => {
  await renderChart();
});

watch(
  () => [props.graph, props.id],
  async () => {
    loading.value = true;
    await renderChart();
  }
);

onMounted(async () => {
  await renderChart();

  mut = new MutationObserver(async (mutations) => {
    for (const m of mutations) {
      if (m.attributeName === "class") {
        await renderChart();
        break;
      }
    }
  });
  mut.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  if (window.matchMedia) {
    mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    mediaQuery.addEventListener("change", renderChart);
  }
});

onUnmounted(() => {
  if (mut) mut.disconnect();
  if (mediaQuery) mediaQuery.removeEventListener("change", renderChart);
});
</script>
