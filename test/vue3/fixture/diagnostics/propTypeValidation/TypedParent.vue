<template>
  <typed-child :title="42" />
  <typed-child title="Valid" :count="3" />
</template>

<script lang="ts">
import { defineComponent } from 'vue';
import TypedChild from './TypedChild.vue';

export default defineComponent({ components: { TypedChild } });
</script>
