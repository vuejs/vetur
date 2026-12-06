<template>
  <typed-child :payload="{ code: 'wrong' }" />
</template>
<script lang="ts">
import { defineComponent } from 'vue';
import TypedChild from './TypedChild.vue';
export default defineComponent({ components: { TypedChild } });
</script>
