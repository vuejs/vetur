<template><div>{{ payload.code }}</div></template>
<script lang="ts">
import { defineComponent, PropType } from 'vue';
interface Payload { code: number }
export default defineComponent({
  props: { payload: { type: Object as PropType<Payload>, required: true } }
});
</script>
