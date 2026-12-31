<script lang="ts">
import Vue, { PropType } from 'vue';

interface Item {
  label: string;
}

export default Vue.extend({
  props: {
    item: { type: Object as PropType<Item>, required: false },
    str: String,
    bool: Boolean,
    callback: {
      type: Function as PropType<() => void>
    },
    arr: Array as PropType<string[]>,
    camelCase: { type: Boolean, default: false }
  }
});
</script>
