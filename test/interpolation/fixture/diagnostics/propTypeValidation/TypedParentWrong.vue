<template>
  <typed-child :payload="{ code: 'wrong' }" />
</template>
<script lang="ts">
import Vue from 'vue';
import TypedChild from './TypedChild.vue';
export default Vue.extend({ components: { TypedChild } });
</script>
