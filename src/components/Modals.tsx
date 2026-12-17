import React from 'react';
import {
  BIOME_INFO,
  CAR_TYPE_DEFS,
  CRAFT_RECIPES,
  ERA_SPECS,
  ITEM_DEFS,
  ROUTE_NODES,
  eraRank,
} from '../game/data';
import { SaveSlotId } from '../game/saveSystem';
import {
  ActiveModal,
  BanditWreckChoice,
  CarType,
  GameHudSnapshot,
  ItemId,
  NpcRole,
  SaveSlotSummary,
} from '../game/types';
import {
  Castle,
  Check,
  Droplets,
  Flame,
  Hammer,
  Plus,
  Save,
  Shield,
  TrainFront,
  UserPlus,
  Wrench,
  X,
  Zap,
} from 'lucide-react';

interface ModalsProps {
  activeModal: ActiveModal;
  hud: GameHudSnapshot;
  saveSlots: SaveSlotSummary[];
  onClose: () => void;
  onEquipWeapon: (id: ItemId) => void;
  onUseConsumable: (id: ItemId) => void;
  onCraft: (recipeId: string) => void;
  onUpgradeEra: () => void;
  onAttachCar: (carType: CarType) => void;
  onInstallCowcatcher: () => void;
  onRefuel: () => void;
  onAssignRole: (crewId: string, role: NpcRole) => void;
  onMarketTrade: (offerId: string) => void;
  onRecruitMarket: () => void;
  onSelectRoute: (nodeId: string) => void;
  onStationRepairAll: () => void;
  onStationRefillWater: () => void;
  onStationRechargePower: () => void;
  onStationTrade: (offerId: string) => void;
  onRecruitStation: () => void;
  onResolveBanditWreck: (choice: BanditWreckChoice) => void;
  onSaveSlot: (slotId: SaveSlotId) => void;
  onLoadSlot: (slotId: SaveSlotId) => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const GameModals: React.FC<ModalsProps> = ({
  activeModal,
  hud,
  saveSlots,
  onClose,
  onEquipWeapon,
  onUseConsumable,
  onCraft,
  onUpgradeEra,
  onAttachCar,
  onInstallCowcatcher,
  onRefuel,
  onAssignRole,
  onMarketTrade,
  onRecruitMarket,
  onSelectRoute,
  onStationRepairAll,
  onStationRefillWater,
  onStationRechargePower,
  onStationTrade,
  onRecruitStation,
  onResolveBanditWreck,
  onSaveSlot,
  onLoadSlot,
  onRestart,
  onReturnTitle,
}) => {
  if (activeModal === 'none') return null;

  const ownedItems = (Object.keys(ITEM_DEFS) as ItemId[]).filter(
    (id) => (hud.inventory[id] || 0) > 0,
  );
  const currentSpec = ERA_SPECS[hud.era];
  const nextSpec = currentSpec.nextEra ? ERA_SPECS[currentSpec.nextEra] : null;
  const curRouteNode = ROUTE_NODES.find((n) => n.id === hud.currentNodeId) || ROUTE_NODES[0];
  const nextRouteNode = ROUTE_NODES.find((n) => n.id === hud.nextNodeId) || ROUTE_NODES[1];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-3xl max-h-[86vh] flex flex-col bg-[#14171c] border border-zinc-700 rounded-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#1b2028] border-b border-zinc-700">
          <h2 className="text-base font-bold uppercase tracking-wider text-amber-400">
            {activeModal === 'inventory' && 'Backpack Inventory & Crafting Bench'}
            {activeModal === 'upgrade' && 'Engine Bay & Locomotive Era Evolution'}
            {activeModal === 'crew' && 'AI Survivor Crew Management'}
            {activeModal === 'market' && 'Rail Market — Merchant Train'}
            {activeModal === 'map' && 'Russia & Europe Rail Network'}
            {activeModal === 'station' && `Fortified Station — ${curRouteNode.name}`}
            {activeModal === 'bandit_victory' && 'Raider Train Destroyed — Spoils of the Rails'}
            {activeModal === 'pause' && 'Game Paused · Save & Load Progress'}
            {activeModal === 'gameover' && 'End of the Line'}
          </h2>
          {activeModal !== 'gameover' && (
            <button
              onClick={onClose}
              className="p-1 rounded hover:bg-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-sm">
          {/* INVENTORY & CRAFTING */}
          {activeModal === 'inventory' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left: Inventory */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                  Backpack &amp; Car Cargo
                </h3>
                <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
                  {ownedItems.length === 0 && (
                    <div className="text-xs text-zinc-500 p-4 border border-zinc-800 rounded">
                      Bag is empty. Stop briefly near wreckage to scavenge supplies!
                    </div>
                  )}
                  {ownedItems.map((id) => {
                    const def = ITEM_DEFS[id];
                    const qty = hud.inventory[id] || 0;
                    const equipped = hud.player.equippedWeapon === id;
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded bg-[#1b1f26] border border-zinc-800"
                      >
                        <div>
                          <div className="font-bold text-zinc-100 flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-sm inline-block"
                              style={{ backgroundColor: def.color }}
                            />
                            <span>{def.name}</span>
                            <span className="text-xs font-mono-num text-amber-400">x{qty}</span>
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">{def.description}</div>
                        </div>

                        {def.category === 'weapon' && (
                          <button
                            onClick={() => onEquipWeapon(id)}
                            className={`px-2.5 py-1 rounded text-xs font-bold shrink-0 cursor-pointer ${
                              equipped
                                ? 'bg-amber-600 text-zinc-950'
                                : 'bg-zinc-700 hover:bg-zinc-600 text-zinc-100'
                            }`}
                          >
                            {equipped ? 'Equipped' : 'Equip'}
                          </button>
                        )}
                        {def.category === 'consumable' && (
                          <button
                            onClick={() => onUseConsumable(id)}
                            className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                          >
                            Use
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Crafting */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Crafting Recipes
                  </h3>
                  <div className="flex gap-1.5 text-[10px]">
                    <span
                      className={`px-1.5 py-0.5 rounded border ${
                        hud.hasWorkbench
                          ? 'border-emerald-600 text-emerald-300 bg-emerald-950/50'
                          : 'border-zinc-700 text-zinc-500'
                      }`}
                    >
                      Workbench
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border ${
                        hud.hasStove
                          ? 'border-orange-600 text-orange-300 bg-orange-950/50'
                          : 'border-zinc-700 text-zinc-500'
                      }`}
                    >
                      Stove
                    </span>
                  </div>
                </div>
                <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
                  {CRAFT_RECIPES.map((rec) => {
                    const outDef = ITEM_DEFS[rec.outputId];
                    const benchOk = !rec.requiresWorkbench || hud.hasWorkbench;
                    const stoveOk = !rec.requiresStove || hud.hasStove;
                    const eraOk = !rec.requiredEra || eraRank(hud.era) >= eraRank(rec.requiredEra);
                    const matOk = Object.entries(rec.ingredients).every(
                      ([id, need]) => (hud.inventory[id as ItemId] || 0) >= (need || 0),
                    );
                    const canCraft = benchOk && stoveOk && eraOk && matOk;
                    return (
                      <div
                        key={rec.id}
                        className="p-2.5 rounded bg-[#1b1f26] border border-zinc-800 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-zinc-100">
                            {outDef.name}{' '}
                            <span className="text-amber-400 font-mono-num">x{rec.outputQty}</span>
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono-num mt-0.5">
                            Materials:{' '}
                            {Object.entries(rec.ingredients)
                              .map(([id, need]) => {
                                const have = hud.inventory[id as ItemId] || 0;
                                return `${ITEM_DEFS[id as ItemId].name} (${have}/${need})`;
                              })
                              .join(' · ')}
                          </div>
                          {(!benchOk || !stoveOk || !eraOk) && (
                            <div className="text-[10px] text-red-400 mt-0.5">
                              {!benchOk && 'Requires Workbench · '}
                              {!stoveOk && 'Requires Stove · '}
                              {!eraOk && rec.requiredEra && `Requires ${ERA_SPECS[rec.requiredEra].name}`}
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => onCraft(rec.id)}
                          disabled={!canCraft}
                          className={`px-3 py-1.5 rounded text-xs font-bold shrink-0 cursor-pointer ${
                            canCraft
                              ? 'bg-amber-600 hover:bg-amber-500 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                          }`}
                        >
                          Craft
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ERA & TRAIN UPGRADE BAY */}
          {activeModal === 'upgrade' && (
            <div className="space-y-4">
              <div className="p-4 rounded bg-[#1b1f26] border border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-wider text-zinc-400">
                    Active Locomotive
                  </div>
                  <div className="text-lg font-bold text-zinc-100 flex items-center gap-2">
                    <TrainFront className="w-5 h-5" style={{ color: currentSpec.accentColor }} />
                    <span>{currentSpec.name}</span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1">{currentSpec.subtitle}</p>
                  <div className="flex flex-wrap gap-3 mt-2 text-xs font-mono-num text-zinc-300">
                    <span>
                      Cars: {hud.carCount}/{currentSpec.maxCars}
                    </span>
                    <span>
                      Grid Power: {hud.powerUsed}/{hud.powerCapacity}
                    </span>
                    <span>Fuel: {currentSpec.fuelName}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {hud.carTypes.map((ct, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-300 font-mono-num"
                      >
                        #{idx + 1} {CAR_TYPE_DEFS[ct].name.split(' ')[1] || CAR_TYPE_DEFS[ct].name}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  onClick={onRefuel}
                  className="px-4 py-2 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold text-xs cursor-pointer shrink-0"
                >
                  Load {currentSpec.fuelName}
                </button>
              </div>

              {/* Cowcatcher Ram Plow Upgrade */}
              <div className="p-4 rounded bg-[#1b1f26] border border-zinc-800 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-zinc-100 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-red-400" />
                    <span>Armored Steel Cowcatcher</span>
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    Mount a reinforced steel wedge on the locomotive nose to smash through fallen
                    timber &amp; bandit barricades automatically while salvaging materials. Cost: 16
                    Scrap Metal, 4 Electronics.
                  </div>
                </div>
                <button
                  onClick={onInstallCowcatcher}
                  disabled={hud.hasCowcatcher}
                  className="px-4 py-2 rounded bg-red-600 hover:bg-red-500 disabled:bg-zinc-800 disabled:text-emerald-400 text-white font-bold text-xs shrink-0 cursor-pointer"
                >
                  {hud.hasCowcatcher ? 'Installed' : 'Install Plow'}
                </button>
              </div>

              {/* Attach New Specialized Train Car */}
              <div className="p-4 rounded bg-[#1b1f26] border border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-zinc-100">Assemble &amp; Couple New Car</div>
                  <span className="text-xs font-mono-num text-zinc-400">
                    Car Slots: {hud.carCount}/{currentSpec.maxCars}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(['enclosed', 'flatcar', 'tank', 'greenhouse', 'howitzer'] as CarType[]).map((ct) => {
                    const cDef = CAR_TYPE_DEFS[ct];
                    const costStr = Object.entries(cDef.cost)
                      .map(([id, n]) => `${n} ${ITEM_DEFS[id as ItemId].name}`)
                      .join(' · ');
                    return (
                      <div
                        key={ct}
                        className="p-3 rounded bg-[#14171c] border border-zinc-700/90 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-xs text-zinc-100" style={{ color: cDef.accent }}>
                            {cDef.name}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">{cDef.subtitle}</div>
                          <div className="text-[10px] font-mono-num text-amber-300 mt-1">{costStr}</div>
                        </div>
                        <button
                          onClick={() => onAttachCar(ct)}
                          disabled={hud.carCount >= currentSpec.maxCars}
                          className="flex items-center justify-center gap-1 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold text-xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>
                            {hud.carCount >= currentSpec.maxCars ? 'Era Limit Full' : 'Couple Car'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Era Evolution */}
              {nextSpec && currentSpec.upgradeCost ? (
                <div className="p-4 rounded bg-[#15202b] border border-cyan-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-cyan-400 font-bold">
                      Next Era Evolution
                    </div>
                    <div className="text-base font-bold text-white mt-0.5">{nextSpec.name}</div>
                    <div className="text-xs text-zinc-300 mt-0.5">{nextSpec.subtitle}</div>
                    <div className="text-xs font-mono-num text-amber-300 mt-2">
                      Requirements:{' '}
                      {Object.entries(currentSpec.upgradeCost)
                        .map(([id, need]) => {
                          const have = hud.inventory[id as ItemId] || 0;
                          return `${ITEM_DEFS[id as ItemId].name} (${have}/${need})`;
                        })
                        .join(' · ')}
                    </div>
                  </div>
                  <button
                    onClick={onUpgradeEra}
                    className="px-5 py-2.5 rounded bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-xs uppercase tracking-wider shrink-0 cursor-pointer"
                  >
                    Evolve Now
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded bg-[#10262b] border border-cyan-500/60 text-cyan-200 text-xs flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>
                    Peak rail engineering reached: Electric Mag-Rail Locomotive active!
                  </span>
                </div>
              )}
            </div>
          )}

          {/* CREW MANAGEMENT */}
          {activeModal === 'crew' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-400">
                AI crew automatically engage approaching hostiles, repair damaged defenses, or
                conserve locomotive fuel. Recruit extra survivors at Merchant Trains or Station Forts.
              </p>
              {hud.crew.map((member) => (
                <div
                  key={member.id}
                  className="p-3.5 rounded bg-[#1b1f26] border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-zinc-100 flex flex-wrap items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm inline-block"
                        style={{ backgroundColor: member.shirtColor }}
                      />
                      <span>{member.name}</span>
                      <span className="text-xs font-mono-num text-emerald-400">
                        HP {member.hp}/{member.maxHp}
                      </span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-sky-300">
                        {member.activity || 'Patrolling'}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 italic mt-1">&ldquo;{member.bark}&rdquo;</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { role: 'guard' as NpcRole, label: 'Guard', icon: Shield },
                        { role: 'mechanic' as NpcRole, label: 'Mechanic', icon: Wrench },
                        { role: 'stoker' as NpcRole, label: 'Stoker', icon: Flame },
                      ] as const
                    ).map(({ role, label, icon: Icon }) => {
                      const active = member.role === role;
                      return (
                        <button
                          key={role}
                          onClick={() => onAssignRole(member.id, role)}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-bold cursor-pointer ${
                            active
                              ? 'bg-amber-600 text-zinc-950'
                              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* PARALLEL MARKET TRAIN */}
          {activeModal === 'market' && (
            <div className="space-y-4">
              {hud.encounter.type !== 'market' ? (
                <div className="p-4 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 text-xs">
                  The Merchant Train has pulled away onto a diverging line.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs text-emerald-300 bg-emerald-950/60 border border-emerald-700 px-3 py-2 rounded">
                    <span>Merchant Train running alongside. Trade before the junction splits!</span>
                    <span className="font-mono-num font-bold">
                      {hud.encounter.timeRemaining}s remaining
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {hud.encounter.offers.map((offer) => {
                      const giveDef = ITEM_DEFS[offer.giveId];
                      const costDef = ITEM_DEFS[offer.costId];
                      const have = hud.inventory[offer.costId] || 0;
                      const canBuy = offer.stock > 0 && have >= offer.costQty;
                      return (
                        <div
                          key={offer.id}
                          className="p-3 rounded bg-[#1b1f26] border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-zinc-100">
                              +{offer.giveQty} {giveDef.name}
                            </div>
                            <div className="text-xs text-zinc-400 font-mono-num">
                              Cost: {offer.costQty} {costDef.name} (Owned: {have})
                            </div>
                            <div className="text-[10px] text-zinc-500 font-mono-num">
                              Stock: {offer.stock}
                            </div>
                          </div>
                          <button
                            onClick={() => onMarketTrade(offer.id)}
                            disabled={!canBuy}
                            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 font-bold text-xs cursor-pointer"
                          >
                            Barter
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {hud.encounter.recruitAvailable && (
                    <div className="p-3.5 rounded bg-[#17212b] border border-blue-700 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-blue-200 flex items-center gap-2">
                          <UserPlus className="w-4 h-4" />
                          <span>Recruit New Survivor</span>
                        </div>
                        <div className="text-xs text-zinc-300 mt-0.5">
                          A drifter aboard the trade train wants to join your crew. Cost: 2 Rations
                          &amp; 8 Scrap Metal.
                        </div>
                      </div>
                      <button
                        onClick={onRecruitMarket}
                        className="px-3.5 py-2 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shrink-0 cursor-pointer"
                      >
                        Hire Crew
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* RUSSIA & EUROPE RAILWAY MAP */}
          {activeModal === 'map' && (
            <div className="space-y-4">
              <div className="relative w-full h-[290px] rounded border border-zinc-700 bg-[#0e1318] overflow-hidden">
                {/* Subtle geographic region labels */}
                <div className="absolute left-3 top-2 text-[10px] uppercase tracking-widest text-zinc-500 font-bold">
                  Central Europe
                </div>
                <div className="absolute left-[40%] top-2 text-[10px] uppercase tracking-widest text-zinc-500 font-bold">
                  Eastern Europe
                </div>
                <div className="absolute right-3 top-2 text-[10px] uppercase tracking-widest text-zinc-500 font-bold">
                  Russia &amp; Ural Mountains
                </div>

                {/* Rail connection lines */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                  {ROUTE_NODES.map((node) =>
                    node.nextIds.map((tid) => {
                      const target = ROUTE_NODES.find((n) => n.id === tid);
                      if (!target) return null;
                      const isActivePath =
                        node.id === curRouteNode.id && tid === nextRouteNode.id;
                      const isCandidatePath = node.id === curRouteNode.id;
                      return (
                        <line
                          key={`${node.id}-${tid}`}
                          x1={`${node.x}%`}
                          y1={`${node.y}%`}
                          x2={`${target.x}%`}
                          y2={`${target.y}%`}
                          stroke={
                            isActivePath
                              ? '#f59e0b'
                              : isCandidatePath
                                ? '#38bdf8'
                                : '#334155'
                          }
                          strokeWidth={isActivePath ? 3 : 2}
                          strokeDasharray={isActivePath ? undefined : '5 4'}
                        />
                      );
                    }),
                  )}
                </svg>

                {/* Map Nodes */}
                {ROUTE_NODES.map((node) => {
                  const isCurrent = node.id === curRouteNode.id;
                  const isNext = node.id === nextRouteNode.id;
                  const isSelectable = curRouteNode.nextIds.includes(node.id);
                  const bInfo = BIOME_INFO[node.biome];
                  return (
                    <button
                      key={node.id}
                      onClick={() => isSelectable && onSelectRoute(node.id)}
                      style={{
                        left: `${node.x}%`,
                        top: `${node.y}%`,
                        borderColor: isCurrent
                          ? '#f59e0b'
                          : isNext
                            ? '#38bdf8'
                            : bInfo.badgeColor,
                      }}
                      title={`${node.name} — ${bInfo.label}`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded border text-left transition-transform ${
                        isCurrent
                          ? 'bg-amber-600 text-zinc-950 font-bold scale-105 z-20'
                          : isNext
                            ? 'bg-sky-950 text-sky-100 font-bold z-10'
                            : isSelectable
                              ? 'bg-[#1b222c] hover:bg-[#242e3b] text-zinc-100 cursor-pointer z-10'
                              : 'bg-[#14181f] text-zinc-400 cursor-default'
                      }`}
                    >
                      <div className="text-[10px] leading-tight whitespace-nowrap">
                        {isCurrent && '★ '}
                        {node.name}
                      </div>
                      <div className="text-[9px] opacity-80 whitespace-nowrap">
                        {node.biome === 'station_fort'
                          ? 'Fortress'
                          : node.biome === 'city'
                            ? 'City (Dense)'
                            : node.biome === 'yard'
                              ? 'Yard & Depot'
                              : 'Steppe'}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded bg-[#1b1f26] border border-zinc-800">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Current Train Position
                  </div>
                  <div className="font-bold text-amber-400 mt-0.5">
                    {curRouteNode.name} ({curRouteNode.region})
                  </div>
                  <div className="text-xs text-zinc-300 mt-1">{curRouteNode.description}</div>
                  <div className="text-xs font-mono-num text-zinc-400 mt-2">
                    Segment Progress: {hud.segmentProgressKm.toFixed(1)} /{' '}
                    {hud.segmentTotalKm.toFixed(1)} km
                  </div>
                </div>

                <div className="p-3 rounded bg-[#1b1f26] border border-zinc-800">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400 mb-2">
                    Select Next Junction Destination
                  </div>
                  <div className="space-y-1.5">
                    {curRouteNode.nextIds.map((nid) => {
                      const cand = ROUTE_NODES.find((n) => n.id === nid);
                      if (!cand) return null;
                      const chosen = cand.id === nextRouteNode.id;
                      const bInfo = BIOME_INFO[cand.biome];
                      return (
                        <button
                          key={cand.id}
                          onClick={() => onSelectRoute(cand.id)}
                          className={`w-full p-2 rounded border text-left text-xs cursor-pointer flex items-center justify-between gap-2 ${
                            chosen
                              ? 'bg-amber-600/20 border-amber-500 text-amber-100'
                              : 'bg-[#14171c] border-zinc-700 hover:border-zinc-500 text-zinc-300'
                          }`}
                        >
                          <div>
                            <div className="font-bold">{cand.name}</div>
                            <div className="text-[10px]" style={{ color: bInfo.badgeColor }}>
                              {bInfo.label}
                            </div>
                          </div>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-zinc-800">
                            {chosen ? 'Selected' : 'Route Here'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* FORTIFIED STATION MODAL */}
          {activeModal === 'station' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded bg-[#0f2230] border border-sky-600 text-sky-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Castle className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-sm">Garrison {curRouteNode.name}</div>
                    <div className="opacity-85 mt-0.5">
                      Watchtowers &amp; concrete bastions keep this perimeter secure. Use the
                      station depot to repair cars, barter cargo, or hire mechanics.
                    </div>
                  </div>
                </div>
                <button
                  onClick={onStationRepairAll}
                  className="px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs shrink-0 cursor-pointer"
                >
                  Repair All &amp; Heal Crew
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  onClick={onStationRefillWater}
                  className="flex items-center justify-center gap-2 py-2 px-3 rounded bg-[#13222e] hover:bg-[#193042] border border-sky-700 text-sky-200 font-bold text-xs cursor-pointer"
                >
                  <Droplets className="w-4 h-4 text-sky-400" />
                  <span>Refill Boiler Water Tank (Free)</span>
                </button>
                {hud.era === 'electric' && (
                  <button
                    onClick={onStationRechargePower}
                    className="flex items-center justify-center gap-2 py-2 px-3 rounded bg-[#0f252b] hover:bg-[#14343d] border border-cyan-600 text-cyan-200 font-bold text-xs cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-cyan-400" />
                    <span>Recharge Mag-Rail Cells (Free)</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {hud.stationOffers.map((offer) => {
                  const giveDef = ITEM_DEFS[offer.giveId];
                  const costDef = ITEM_DEFS[offer.costId];
                  const have = hud.inventory[offer.costId] || 0;
                  const canBuy = offer.stock > 0 && have >= offer.costQty;
                  return (
                    <div
                      key={offer.id}
                      className="p-3 rounded bg-[#1b1f26] border border-zinc-800 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-bold text-zinc-100">
                          +{offer.giveQty} {giveDef.name}
                        </div>
                        <div className="text-xs text-zinc-400 font-mono-num">
                          Cost: {offer.costQty} {costDef.name} (Owned: {have})
                        </div>
                        <div className="text-[10px] text-zinc-500 font-mono-num">
                          Station Stock: {offer.stock}
                        </div>
                      </div>
                      <button
                        onClick={() => onStationTrade(offer.id)}
                        disabled={!canBuy}
                        className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white font-bold text-xs cursor-pointer"
                      >
                        Barter
                      </button>
                    </div>
                  );
                })}
              </div>

              {hud.crew.length < 4 && (
                <div className="p-3.5 rounded bg-[#17212b] border border-blue-700 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-blue-200 flex items-center gap-2">
                      <UserPlus className="w-4 h-4" />
                      <span>Recruit Garrison Mechanic</span>
                    </div>
                    <div className="text-xs text-zinc-300 mt-0.5">
                      A fort guard is ready to join and maintain train cars &amp; planters. Cost: 2
                      Rations &amp; 6 Scrap Metal.
                    </div>
                  </div>
                  <button
                    onClick={onRecruitStation}
                    className="px-3.5 py-2 rounded bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shrink-0 cursor-pointer"
                  >
                    Hire Crew
                  </button>
                </div>
              )}
            </div>
          )}

          {/* BANDIT WRECK VICTORY CHOICE */}
          {activeModal === 'bandit_victory' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded bg-amber-950/60 border border-amber-600/80 text-amber-100 text-xs">
                All raiders have been eliminated and their locomotive is smoking on the adjacent
                track. What are your orders, Captain?
              </div>

              <div className="grid grid-cols-1 gap-3">
                <button
                  onClick={() => onResolveBanditWreck('loot')}
                  className="p-4 rounded bg-[#1b1f26] hover:bg-[#232933] border border-amber-600/70 text-left transition-colors cursor-pointer"
                >
                  <div className="font-bold text-amber-400 text-sm">
                    1. Stop Briefly to Loot the Wreck
                  </div>
                  <div className="text-xs text-zinc-300 mt-1">
                    Halts beside the raider wreck and spawns 3 high-value supply crates (Ammo,
                    Electronics, Fuel, Medkits, or Shotgun). Step onto the track [E] and roll out
                    before infected swarm!
                  </div>
                </button>

                <button
                  onClick={() => onResolveBanditWreck('take_car')}
                  className="p-4 rounded bg-[#1b1f26] hover:bg-[#232933] border border-cyan-600/70 text-left transition-colors cursor-pointer"
                >
                  <div className="font-bold text-cyan-300 text-sm">
                    2. Claim &amp; Couple Raider Car (
                    {hud.carCount < hud.maxCars
                      ? `Cars ${hud.carCount} -> ${hud.carCount + 1}`
                      : 'Salvage for Materials'}
                    )
                  </div>
                  <div className="text-xs text-zinc-300 mt-1">
                    {hud.carCount < hud.maxCars
                      ? 'Couples the captured armored raider car straight onto your consist for free!'
                      : 'Era car capacity is full — strip the car for +28 Scrap Metal, +6 Electronics, and +14 Ammo.'}
                  </div>
                </button>

                <button
                  onClick={() => onResolveBanditWreck('leave')}
                  className="p-3.5 rounded bg-[#16191f] hover:bg-[#1f242c] border border-zinc-700 text-left transition-colors cursor-pointer"
                >
                  <div className="font-bold text-zinc-200 text-sm">
                    3. Leave Wreck &amp; Keep Moving
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    Save fuel and momentum — leave the burning railcar behind.
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* PAUSE & SAVE/LOAD SLOTS */}
          {activeModal === 'pause' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2">
                {saveSlots.map((slot) => (
                  <div
                    key={slot.slotId}
                    className="flex items-center justify-between gap-3 p-3 rounded bg-[#1b1f26] border border-zinc-800"
                  >
                    <div>
                      <div className="font-bold text-zinc-100">{slot.label}</div>
                      {slot.exists ? (
                        <div className="text-xs text-zinc-400 font-mono-num">
                          Day {slot.day} · {slot.distanceKm?.toFixed(1)} km · Crew {slot.crewCount} ·{' '}
                          {slot.era ? ERA_SPECS[slot.era].name : ''}
                        </div>
                      ) : (
                        <div className="text-xs text-zinc-500">Empty slot</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {slot.slotId !== 'auto' && (
                        <button
                          onClick={() => onSaveSlot(slot.slotId as SaveSlotId)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold text-xs cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                      )}
                      {slot.exists && (
                        <button
                          onClick={() => onLoadSlot(slot.slotId as SaveSlotId)}
                          className="px-3 py-1.5 rounded bg-zinc-700 hover:bg-zinc-600 text-zinc-100 font-bold text-xs cursor-pointer"
                        >
                          Load
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                <button
                  onClick={onReturnTitle}
                  className="px-4 py-2 rounded bg-zinc-800 hover:bg-red-900/80 border border-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer"
                >
                  Return to Title
                </button>
                <button
                  onClick={onClose}
                  className="px-5 py-2 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 text-xs font-bold cursor-pointer"
                >
                  Resume Game
                </button>
              </div>
            </div>
          )}

          {/* GAME OVER */}
          {activeModal === 'gameover' && (
            <div className="space-y-4 text-center py-4">
              <div className="text-xl font-bold text-red-400">The Train Lost Its Captain</div>
              <p className="text-sm text-zinc-300">{hud.gameOverReason}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-lg mx-auto text-xs font-mono-num">
                <div className="p-2.5 rounded bg-[#1b1f26] border border-zinc-800">
                  <div className="text-zinc-400">Days</div>
                  <div className="text-base font-bold text-white">{hud.day}</div>
                </div>
                <div className="p-2.5 rounded bg-[#1b1f26] border border-zinc-800">
                  <div className="text-zinc-400">Distance</div>
                  <div className="text-base font-bold text-amber-400">
                    {hud.distanceKm.toFixed(1)} km
                  </div>
                </div>
                <div className="p-2.5 rounded bg-[#1b1f26] border border-zinc-800">
                  <div className="text-zinc-400">Infected</div>
                  <div className="text-base font-bold text-red-400">{hud.stats.zombiesKilled}</div>
                </div>
                <div className="p-2.5 rounded bg-[#1b1f26] border border-zinc-800">
                  <div className="text-zinc-400">Raiders</div>
                  <div className="text-base font-bold text-orange-400">
                    {hud.stats.banditsKilled}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2">
                {saveSlots.some((s) => s.exists) && (
                  <button
                    onClick={() => {
                      const first = saveSlots.find((s) => s.exists);
                      if (first) onLoadSlot(first.slotId as SaveSlotId);
                    }}
                    className="px-5 py-2.5 rounded bg-zinc-700 hover:bg-zinc-600 text-white font-bold text-xs cursor-pointer"
                  >
                    Load Latest Save
                  </button>
                )}
                <button
                  onClick={onRestart}
                  className="flex items-center gap-2 px-5 py-2.5 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold text-xs cursor-pointer"
                >
                  <Hammer className="w-4 h-4" />
                  <span>Start New Expedition</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
