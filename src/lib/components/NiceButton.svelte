<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    children,
    handleClick,
    color = "bg-gray-200",
    hoverColor = "hover:bg-gray-300",
    activeColor = "active:bg-gray-300",
    disabled,
    className,
  }: {
    children: Snippet,
    handleClick: () => void,
    color?: string,
    hoverColor?: string,
    activeColor?: string,
    disabled?: boolean,
    className?: string,
  } = $props();
</script>

<button
  disabled={disabled}
  onclick={() => {
    handleClick();
  }}
  class={`${className ?? ""} transition border border-black rounded-lg whitespace-nowrap disabled:hover:cursor-default disabled:text-gray-400 disabled:bg-gray-200 disabled:active:bg-gray-300 ${!disabled ? `${color} ${hoverColor} ${activeColor}` : ""}`}
>
  {@render children()}
</button>
