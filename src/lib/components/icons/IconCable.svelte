<!--
  Cable icon — two plug heads connected by a curved cord.
  Phosphor-style bold stroke, matches other toolbar icons.
-->
<script lang="ts">
  interface Props {
    size?: number;
  }

  let { size = 20 }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 256 256"
  fill="none"
  stroke="currentColor"
  stroke-width="20"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M40 40 L72 72" />
  <path d="M216 216 L184 184" />
  <path d="M72 72 C 96 96, 160 160, 184 184" />
  <rect x="24" y="24" width="48" height="48" rx="8" />
  <rect x="184" y="184" width="48" height="48" rx="8" />
</svg>
