const fs = require('fs');

let code = fs.readFileSync('components/ScheduleEditor.tsx', 'utf-8');

// Replace handleSave
const newHandleSave = `  const handleSave = async () => {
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
  };`;

code = code.replace(/const handleSave = async \(\) => \{[\s\S]*?finally \{\s*setLoading\(false\);\s*\}\s*\};/, newHandleSave);

fs.writeFileSync('components/ScheduleEditor.tsx', code);
console.log('Fixed ScheduleEditor');
