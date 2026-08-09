<template>
  <div class="table-wrap loading-table" aria-busy="true" aria-label="品目一覧を読み込み中">
    <div class="loading-table__head" />
    <div v-for="row in 6" :key="row" class="loading-table__row">
      <span class="skeleton skeleton--id" />
      <span class="skeleton skeleton--name" />
      <span class="skeleton skeleton--price" />
      <span class="skeleton skeleton--comment" />
      <span class="skeleton skeleton--date" />
    </div>
  </div>
</template>
