package dev.aicompanion.entity;

import dev.aicompanion.dream.DreamProject;
import dev.aicompanion.dream.DreamWorkshop;
import java.util.LinkedHashMap;
import java.util.Map;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.tags.ItemTags;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Blocks;

/** Recount the unfinished work on every trip. A recipe, a pickup or a player's repair changes the next trip. */
final class CompanionDreamSupplies {
    private CompanionDreamSupplies() { }

    private static int available(CompanionEntity owner, ItemStack stack) {
        if (stack.isEmpty() || !stack.getComponentsPatch().isEmpty() || owner.carriedForPlayer(stack)
                || owner.keptForPlayer(stack.getItem()) > 0) return 0;
        String id = BuiltInRegistries.ITEM.getKey(stack.getItem()).toString();
        return owner.forPlayer.kept(id) == 0 ? stack.getCount() : 0;
    }

    static int slot(CompanionEntity owner, Item item) {
        for (int i = 0; i < owner.getContainerSize(); i++) {
            var stack = owner.getItem(i);
            if (matches(stack, item) && available(owner, stack) > 0) return i;
        }
        return -1;
    }

    private static boolean matches(ItemStack stack, Item item) {
        if (item == Items.OAK_PLANKS) return stack.is(ItemTags.PLANKS);
        if (item == Items.OAK_FENCE) return stack.getItem() instanceof BlockItem block
                && block.getBlock().defaultBlockState().is(net.minecraft.tags.BlockTags.WOODEN_FENCES);
        if (item == Items.OAK_FENCE_GATE) return stack.getItem() instanceof BlockItem block
                && block.getBlock() instanceof net.minecraft.world.level.block.FenceGateBlock;
        return stack.is(item);
    }

    static int plank(CompanionEntity owner) { return slot(owner, Items.OAK_PLANKS); }

    static int log(CompanionEntity owner) {
        for (int i = 0; i < owner.getContainerSize(); i++) {
            var stack = owner.getItem(i);
            if (stack.is(ItemTags.LOGS) && available(owner, stack) > 0 && boards(stack) != Items.AIR) return i;
        }
        return -1;
    }

    private static Item boards(ItemStack log) {
        String path = BuiltInRegistries.ITEM.getKey(log.getItem()).getPath();
        String wood = path.replaceFirst("^stripped_", "").replaceFirst("_(log|wood|stem|hyphae)$", "");
        return BuiltInRegistries.ITEM.get(ResourceLocation.withDefaultNamespace(wood + "_planks"));
    }

    record Order(String action, int count, String note) { }

    static Order prepare(CompanionEntity owner, ServerLevel level, DreamProject project, BlockPos base, boolean gift) {
        var needs = new LinkedHashMap<Item, Integer>();
        int planks = 1; // One board and one log for the carved keepsake.
        if (!gift) {
            var origin = DreamWorkshop.origin(project, base);
            for (var piece : DreamWorkshop.plan(project).pieces()) {
                if (piece.matches(level.getBlockState(origin.offset(piece.offset())))) continue;
                if (piece.state().is(Blocks.OAK_PLANKS)) planks++;
                else needs.merge(piece.state().getBlock().asItem(), 1, Integer::sum);
            }
            if (project == DreamProject.CITY && planks > 1) {
                int soil = origin.getY() - base.getY() + 1 - CompanionPillarPlan.soilCount(owner.temporaryPillar);
                if (soil > 0) return new Order("gather_dirt", Math.min(32, soil), "Собираю землю для временной опоры.");
            }
        }
        int logs = 0;
        for (var stack : owner.companionInventory) {
            if (stack.is(ItemTags.LOGS) && boards(stack) != Items.AIR) logs += available(owner, stack);
            else if (stack.is(ItemTags.PLANKS)) planks -= available(owner, stack);
            else for (var need : needs.entrySet()) if (matches(stack, need.getKey()))
                need.setValue(need.getValue() - available(owner, stack));
        }
        needs.values().removeIf(n -> n <= 0);
        int timber = Math.max(0, planks);
        for (var e : needs.entrySet()) {
            int n = e.getValue();
            if (e.getKey() == Items.CHISELED_BOOKSHELF) timber += n * 6 + 3 * ((n + 2) / 3);
            else if (e.getKey() == Items.OAK_FENCE) timber += 5 * ((n + 2) / 3);
            else timber += 4 * n;
        }
        int shortfall = 1 + (timber + 3) / 4 + (needs.isEmpty() || owner.hasCraftingTableNearby() ? 0 : 1) - logs;
        if (shortfall > 0) return new Order("gather_wood", Math.min(16, shortfall), "Заготавливаю дерево для мечты.");
        if (needs.isEmpty() && planks <= 0) return null;
        // The same recipe and physical workbench rules as a direct crafting order.
        if (owner.companionInventory.stream().anyMatch(s -> !s.isEmpty() && (owner.carriedForPlayer(s)
                || owner.keptForPlayer(s.getItem()) > 0 || owner.forPlayer.kept(BuiltInRegistries.ITEM.getKey(s.getItem()).toString()) > 0)))
            return new Order("wait", 0, "Сначала отдам тебе отложенные вещи.");
        Item item;
        int count;
        if (!needs.isEmpty()) {
            Map.Entry<Item, Integer> next = needs.entrySet().iterator().next();
            item = next.getKey();
            if (item == Items.OAK_FENCE || item == Items.OAK_FENCE_GATE) {
                var largest = owner.companionInventory.stream().filter(s -> s.is(ItemTags.LOGS) && available(owner, s) > 0)
                        .max(java.util.Comparator.comparingInt(ItemStack::getCount)).orElseThrow();
                String wood = BuiltInRegistries.ITEM.getKey(boards(largest)).getPath().replaceFirst("_planks$", "");
                item = BuiltInRegistries.ITEM.get(ResourceLocation.withDefaultNamespace(
                        wood + (item == Items.OAK_FENCE ? "_fence" : "_fence_gate")));
            }
            count = Math.min(6, next.getValue());
        } else {
            var wood = owner.getItem(log(owner));
            item = boards(wood);
            count = Math.min(32, Math.min(wood.getCount() * 4, planks));
        }
        var result = owner.craftItemResult(BuiltInRegistries.ITEM.getKey(item).toString(), count);
        return result.success() ? new Order("craft", 0, "Готовлю детали на верстаке.") : new Order("wait", 0, result.message());
    }
}
