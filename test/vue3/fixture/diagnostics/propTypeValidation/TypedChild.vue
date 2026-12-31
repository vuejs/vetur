<template>
  <span>{{ title }}</span>
</template>

<script lang="ts">
import { Vue, prop } from 'vue-class-component';

class Props {
  title!: string;
  count = prop({ type: Number, default: 1 });
}

export default class TypedChild extends Vue.with(Props) {}
</script>
