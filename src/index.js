import { Queue } from '@forge/events';
import api, { route } from '@forge/api';

// Crear la cola de eventos asíncronos
const queue = new Queue({ key: 'role-changes-queue' });

/**
 * Post-function principal: Solo encola el evento
 * Se ejecuta rápido (< 25 segundos)
 */
export const postfunction = async (event) => {
    console.log('='.repeat(80));
    console.log('🚀 POST FUNCTION INICIADA');
    console.log('📝 Issue:', event.issue.key);
    console.log('='.repeat(80));
    
    try {
        // Encolar el evento para procesamiento asíncrono
        const { jobId } = await queue.push({
            body: {
                issueKey: event.issue.key,
                transitionName: event.transition?.name || 'N/A',
                timestamp: new Date().toISOString()
            }
        });
        
        console.log(`✅ Evento encolado con Job ID: ${jobId}`);
        
        // Agregar comentario inicial
        await addComment(
            event.issue.key,
            '⏳ *Procesamiento de cambios de rol iniciado*\n\n' +
            'El archivo Excel está siendo procesado en segundo plano.\n' +
            'Recibirás una notificación cuando se complete.'
        );
        
        console.log('='.repeat(80));
        console.log('✅ POST FUNCTION COMPLETADA - Evento encolado');
        console.log('='.repeat(80));
        
        return { success: true, jobId, issueKey: event.issue.key };
        
    } catch (error) {
        console.error('❌ ERROR encolando evento:', error.message);
        
        await addComment(
            event.issue.key,
            `❌ *Error iniciando procesamiento*\n\nError: ${error.message}`
        );
        
        return { success: false, error: error.message };
    }
};

/**
 * Agrega un comentario a la issue de Jira
 */
async function addComment(issueKey, text) {
    try {
        await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                body: {
                    type: 'doc',
                    version: 1,
                    content: [{
                        type: 'paragraph',
                        content: [{
                            type: 'text',
                            text: text
                        }]
                    }]
                }
            })
        });
        console.log('✅ Comentario agregado a Jira');
    } catch (error) {
        console.error('❌ Error agregando comentario:', error);
    }
}