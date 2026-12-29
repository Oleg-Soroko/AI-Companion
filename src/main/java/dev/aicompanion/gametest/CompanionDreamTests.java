package dev.aicompanion.gametest;

import dev.aicompanion.AICompanionMod;
import dev.aicompanion.client.CompanionLocalCommands;
import dev.aicompanion.client.CompanionPlanCodec;
import dev.aicompanion.dream.Dream;
import dev.aicompanion.dream.Dreams;
import dev.aicompanion.entity.CompanionBuildPlacement;
import dev.aicompanion.entity.CompanionBuildPlans;
import java.util.Set;
import net.minecraft.core.BlockPos;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.item.ItemEntity;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.gametest.framework.GameTest;
import net.minecraft.gametest.framework.GameTestHelper;
import net.neoforged.neoforge.gametest.GameTestHolder;
import net.neoforged.neoforge.gametest.PrefixGameTestTemplate;

@GameTestHolder(AICompanionMod.MOD_ID)
@PrefixGameTestTemplate(false)
public final class CompanionDreamTests {
    private static boolean awarded(ServerPlayer player, String path) {
        var id = ResourceLocation.fromNamespaceAndPath(AICompanionMod.MOD_ID, "dreams/" + path);
        var holder = player.server.getAdvancements().get(id);
        if (holder == null) throw new AssertionError("Missing advancement " + id);
        return player.getAdvancements().getOrStartProgress(holder).isDone();
    }

    @GameTest(template = "empty")
    public static void dreamQuestionsAndSwitchRespectTheServerJournal(GameTestHelper h) {
        var player = h.makeMockServerPlayerInLevel();
        var question = CompanionLocalCommands.route("Олег, о чём ты мечтаешь?", "Олег");
        h.assertTrue(Dreams.QUESTION.equals(question) && !CompanionPlanCodec.ACTIONS.contains(question), "Local question only");
        h.assertTrue(Dreams.question("о чем ты мечтаешь, и построй дом") == null, "Keep compound requests intact");
        Dreams.configure(player, false);
        h.assertTrue(Dreams.answer(player, question).contains("выключены") && Dreams.read(player).active() == null, "Off at entry");
        Dreams.configure(player, true);
        h.assertTrue(Dreams.answer(player, question).contains("библиотеку"), "Oleg remembers his first project");
        var help = CompanionLocalCommands.route("Что нужно для твоей мечты?", "Олег");
        h.assertTrue(Dreams.answer(player, help).contains("66 книжных полок"), "Practical help");
        Dreams.configure(player, false);
        h.assertTrue(!Dreams.enabled(player), "No progress while disabled");
        Dreams.configure(player, true);
        h.assertTrue(Dreams.read(player).active() == Dream.LIBRARIAN, "Keep the active project");
        h.succeed();
    }
}
