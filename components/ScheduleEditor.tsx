import React, { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { ScheduleTimeBlock, WeeklySchedule } from "../types";
import { X, Plus, Trash2, Save, Wand2 } from "lucide-react";
import { motion } from "framer-motion";

interface ScheduleEditorProps {
  onClose: () => void;
  onUpdate: () => void;
  timeBlocks: ScheduleTimeBlock[];
  weeklySchedules: WeeklySchedule[];
  user: any;
}

const DAYS = [
  { id: 0, name: "Ahad" },
  { id: 1, name: "Senin" },
  { id: 2, name: "Selasa" },
  { id: 3, name: "Rabu" },
  { id: 4, name: "Kamis" },
  { id: 5, name: "Jumat" },
  { id: 6, name: "Sabtu" }
];

export const ScheduleEditor: React.FC<ScheduleEditorProps> = ({ onClose, onUpdate, timeBlocks, weeklySchedules, user }) => {
  const [localBlocks, setLocalBlocks] = useState<Partial<ScheduleTimeBlock>[]>(
    timeBlocks.length > 0 ? timeBlocks : []
  );
  const [localSchedules, setLocalSchedules] = useState<Partial<WeeklySchedule>[]>(weeklySchedules);
  const [loading, setLoading] = useState(false);

  const [confirmImport, setConfirmImport] = useState(false);

  const handleAddBlock = () => {
    const newBlock: Partial<ScheduleTimeBlock> = {
      id: "temp-" + Date.now(),
      user_id: user.id,
      block_name: "",
      order_index: localBlocks.length,
      notification_time: ""
    };
    setLocalBlocks([...localBlocks, newBlock]);
  };

  const handleUpdateBlock = (id: string, field: keyof ScheduleTimeBlock, value: any) => {
    setLocalBlocks(localBlocks.map(b => b.id === id ? { ...b, [field]: value } : b));
  };

  const handleDeleteBlock = (id: string) => {
    setLocalBlocks(localBlocks.filter(b => b.id !== id));
    setLocalSchedules(localSchedules.filter(s => s.time_block_id !== id));
  };

  const handleUpdateSchedule = (timeBlockId: string, dayOfWeek: number, activityName: string) => {
    const existingIndex = localSchedules.findIndex(s => s.time_block_id === timeBlockId && s.day_of_week === dayOfWeek);
    
    if (activityName.trim() === "") {
      if (existingIndex >= 0) {
        const newSchedules = [...localSchedules];
        newSchedules.splice(existingIndex, 1);
        setLocalSchedules(newSchedules);
      }
      return;
    }

    if (existingIndex >= 0) {
      const newSchedules = [...localSchedules];
      newSchedules[existingIndex].activity_name = activityName;
      setLocalSchedules(newSchedules);
    } else {
      setLocalSchedules([...localSchedules, {
        id: "temp-s-" + Date.now() + Math.random(),
        user_id: user.id,
        time_block_id: timeBlockId,
        day_of_week: dayOfWeek,
        activity_name: activityName
      }]);
    }
  };

    const handleSave = async () => {
    setLoading(true);
    try {
      // blocksToDelete: in timeBlocks but not in localBlocks
      const blocksToDelete = timeBlocks.filter(ob => !localBlocks.find(lb => lb.id === ob.id));
      // blocksToUpdate: in both
      const blocksToUpdate = localBlocks.filter(lb => timeBlocks.find(ob => ob.id === lb.id));
      // blocksToInsert: in localBlocks but not in timeBlocks
      const blocksToInsert = localBlocks.filter(lb => !timeBlocks.find(ob => ob.id === lb.id));

      if (blocksToDelete.length > 0) {
          await supabase.from('schedule_time_blocks').delete().in('id', blocksToDelete.map(b => b.id));
      }

      const newIdMapping = {}; // temp ID to real ID

      for (let i = 0; i < blocksToInsert.length; i++) {
          const b = blocksToInsert[i];
          const { data } = await supabase.from('schedule_time_blocks').insert({
              user_id: user.id,
              block_name: b.block_name,
              order_index: localBlocks.findIndex(lb => lb.id === b.id),
              notification_time: b.notification_time || null
          }).select().single();
          if (data) {
              newIdMapping[b.id] = data.id;
          }
      }

      for (let i = 0; i < blocksToUpdate.length; i++) {
          const b = blocksToUpdate[i];
          await supabase.from('schedule_time_blocks').update({
              block_name: b.block_name,
              order_index: localBlocks.findIndex(lb => lb.id === b.id),
              notification_time: b.notification_time || null
          }).eq('id', b.id);
      }

      // Schedules
      const schedulesToDelete = weeklySchedules.filter(os => !localSchedules.find(ls => ls.id === os.id));
      const schedulesToUpdate = localSchedules.filter(ls => weeklySchedules.find(os => os.id === ls.id));
      const schedulesToInsert = localSchedules.filter(ls => !weeklySchedules.find(os => os.id === ls.id));

      if (schedulesToDelete.length > 0) {
          await supabase.from('weekly_schedules').delete().in('id', schedulesToDelete.map(s => s.id));
      }

      for (const s of schedulesToUpdate) {
          await supabase.from('weekly_schedules').update({
              activity_name: s.activity_name
          }).eq('id', s.id);
      }

      const finalSchedulesToInsert = schedulesToInsert.map(s => ({
          user_id: user.id,
          time_block_id: newIdMapping[s.time_block_id] || s.time_block_id,
          day_of_week: s.day_of_week,
          activity_name: s.activity_name
      }));

      if (finalSchedulesToInsert.length > 0) {
          await supabase.from('weekly_schedules').insert(finalSchedulesToInsert);
      }

      onUpdate();
      onClose();
    } catch (err) {
      console.error(err);
      alert("Gagal menyimpan schedule.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-slate-900 border border-slate-700/50 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl"
      >
        <div className="p-5 border-b border-slate-700/50 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold text-light-text">Editor Schedule Mingguan</h2>
            <p className="text-xs text-medium-text mt-1">Atur blok waktu dan aktivitas Anda</p>
          </div>
          <button onClick={onClose} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar">
          {localBlocks.map((block, idx) => (
            <div key={block.id} className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4">
              <div className="flex flex-wrap gap-3 mb-4 items-end">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-medium text-slate-400 mb-1">Nama Blok Waktu (Misal: 04.00 - 04.30)</label>
                  <input 
                    type="text" 
                    value={block.block_name || ""}
                    onChange={e => handleUpdateBlock(block.id!, "block_name", e.target.value)}
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg p-2 text-sm text-white focus:border-primary focus:outline-none"
                    placeholder="Waktu / Sesi"
                  />
                </div>
                <div className="w-[150px]">
                  <label className="block text-xs font-medium text-slate-400 mb-1">Notifikasi (Jam)</label>
                  <input 
                    type="time" 
                    value={block.notification_time || ""}
                    onChange={e => handleUpdateBlock(block.id!, "notification_time", e.target.value)}
                    className="w-full bg-slate-900 border border-slate-600 rounded-lg p-2 text-sm text-white focus:border-primary focus:outline-none"
                  />
                </div>
                <button 
                  onClick={() => handleDeleteBlock(block.id!)}
                  className="p-2.5 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
                {DAYS.map(day => {
                  const schedule = localSchedules.find(s => s.time_block_id === block.id && s.day_of_week === day.id);
                  return (
                    <div key={day.id} className="space-y-1">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider pl-1">{day.name}</label>
                      <input 
                        type="text"
                        value={schedule?.activity_name || ""}
                        onChange={e => handleUpdateSchedule(block.id!, day.id, e.target.value)}
                        placeholder="Kosong"
                        className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white focus:border-primary focus:outline-none placeholder-slate-500"
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          ))}

          <button 
            onClick={handleAddBlock}
            className="w-full py-3 border-2 border-dashed border-slate-700 rounded-xl text-slate-400 hover:text-primary hover:border-primary/50 transition-colors flex items-center justify-center gap-2 font-medium"
          >
            <Plus className="w-5 h-5" />
            Tambah Blok Waktu
          </button>
        </div>

        <div className="p-5 border-t border-slate-700/50 flex justify-end gap-3 bg-slate-900 rounded-b-2xl">
          <button 
            onClick={onClose}
            className="px-5 py-2.5 text-sm font-bold text-slate-300 hover:text-white transition-colors"
          >
            Batal
          </button>
          <button 
            onClick={handleSave}
            disabled={loading}
            className="flex items-center gap-2 px-6 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-lg font-bold transition-colors disabled:opacity-50"
          >
            {loading ? "Menyimpan..." : (
              <>
                <Save className="w-4 h-4" />
                Simpan Schedule
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default ScheduleEditor;
