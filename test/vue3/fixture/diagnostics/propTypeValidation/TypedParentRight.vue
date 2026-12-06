<template>
  <typed-child :payload="{ code: 1 }" />
</template>
<script lang="ts">
import { defineComponent } from 'vue';
import TypedChild from './TypedChild.vue';
export default defineComponent({ components: { TypedChild } });
</script>
