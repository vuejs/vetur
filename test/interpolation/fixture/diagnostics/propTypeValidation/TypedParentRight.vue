<template>
  <typed-child :payload="{ code: 1 }" />
</template>
<script lang="ts">
import Vue from 'vue';
import TypedChild from './TypedChild.vue';
export default Vue.extend({ components: { TypedChild } });
</script>
