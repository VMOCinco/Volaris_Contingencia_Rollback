import api, { route } from '@forge/api';
import { InvocationError, InvocationErrorCode } from '@forge/events';
import { getSnapLogicToken, processRoleChanges } from './services/snaplogic';
import { processExcelFile } from './services/excel-processor';

/**
 * Consumer de eventos asíncronos
 * Se ejecuta en segundo plano con timeout de hasta 15 minutos
 */
export async function handler(event, context) {
    const { issueKey, transitionName, timestamp } = event.body;
    
    console.log('='.repeat(80));
    console.log('🔄 ASYNC CONSUMER INICIADO');
    console.log('📝 Issue:', issueKey);
    console.log('🔄 Transición:', transitionName);
    console.log('🆔 Job ID:', event.jobId);
    console.log('⏰ Timestamp:', timestamp);
    
    // Mostrar información de reintentos si existen
    if (event.retryContext) {
        console.log('🔄 Retry Count:', event.retryContext.retryCount);
        console.log('🔄 Retry Reason:', event.retryContext.retryReason);
    }
    
    console.log('='.repeat(80));
    
    try {
        // PASO 1: Obtener adjuntos de la issue
        console.log('\n📎 PASO 1: Obteniendo adjuntos...\n');
        
        const issueResponse = await api
            .asApp()
            .requestJira(route`/rest/api/3/issue/${issueKey}?fields=attachment,summary`);
        
        if (!issueResponse.ok) {
            throw new Error(`Error obteniendo issue: ${issueResponse.status}`);
        }
        
        const issueData = await issueResponse.json();
        const attachments = issueData.fields.attachment || [];
        
        console.log(`Adjuntos encontrados: ${attachments.length}`);
        
        // PASO 2: Buscar archivo Excel
        console.log('\n📄 PASO 2: Buscando archivo Excel...\n');
        
        const excelFile = attachments.find(att => {
            const filename = att.filename.toLowerCase();
            return filename.endsWith('.xlsx') || filename.endsWith('.xls');
        });
        
        if (!excelFile) {
            const message = '⚠️ No se encontró archivo Excel adjunto';
            console.log(message);
            await addComment(issueKey, message);
            return { success: false, message };
        }
        
        console.log(`✅ Excel encontrado: ${excelFile.filename}`);
        console.log(`Attachment ID: ${excelFile.id}`);
        
        // PASO 3: Descargar archivo Excel
        console.log('\n⬇️ PASO 3: Descargando archivo Excel...\n');
        
        const fileResponse = await api
            .asApp()
            .requestJira(route`/rest/api/3/attachment/content/${excelFile.id}`);
        
        if (!fileResponse.ok) {
            throw new Error(`Error descargando archivo: ${fileResponse.status} ${fileResponse.statusText}`);
        }
        
        const arrayBuffer = await fileResponse.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        
        console.log(`✅ Archivo descargado (${buffer.length} bytes)`);
        
        // PASO 4: Procesar Excel
        console.log('\n📊 PASO 4: Procesando datos del Excel...\n');
        const changeRequests = processExcelFile(buffer);
        console.log(`✅ ${changeRequests.length} registros extraídos`);
        
        if (changeRequests.length > 0) {
            console.log('Muestra de primer registro:', JSON.stringify(changeRequests[0], null, 2));
        }
        
        // PASO 5: Obtener token de SnapLogic con reintentos
        console.log('\n🔑 PASO 5: Obteniendo token de autenticación...\n');
        
        let authToken;
        try {
            authToken = await getSnapLogicToken();
            console.log('✅ Token obtenido exitosamente');
        } catch (tokenError) {
            console.error('❌ Error obteniendo token:', tokenError.message);
            
            // Si SnapLogic está rate-limited o tiene error 429
            if (tokenError.message.includes('rate limit') || 
                tokenError.message.includes('429') ||
                tokenError.message.includes('Rate Limit')) {
                
                console.log('⏱️ Rate limit detectado, solicitando reintento en 60 segundos...');
                
                return new InvocationError({
                    retryAfter: 60,
                    retryReason: InvocationErrorCode.FUNCTION_UPSTREAM_RATE_LIMITED,
                    retryData: {
                        issueKey,
                        step: 'getToken',
                        attempt: (event.retryContext?.retryCount || 0) + 1,
                        errorMessage: tokenError.message
                    }
                });
            }
            
            // Otro tipo de error
            throw tokenError;
        }
        
        // PASO 6: Enviar datos a SnapLogic con reintentos
        console.log('\n🚀 PASO 6: Enviando datos a SnapLogic...\n');
        console.log(`Total de cambios a procesar: ${changeRequests.length}`);
        
        let result;
        try {
            result = await processRoleChanges(changeRequests, authToken);
            console.log('✅ Datos enviados y procesados exitosamente');
            console.log('Resultado:', JSON.stringify(result, null, 2));
        } catch (processError) {
            console.error('❌ Error procesando cambios:', processError.message);
            
            // Si SnapLogic está rate-limited o tiene error 429
            if (processError.message.includes('rate limit') || 
                processError.message.includes('429') ||
                processError.message.includes('Rate Limit')) {
                
                console.log('⏱️ Rate limit detectado, solicitando reintento en 60 segundos...');
                
                return new InvocationError({
                    retryAfter: 60,
                    retryReason: InvocationErrorCode.FUNCTION_UPSTREAM_RATE_LIMITED,
                    retryData: {
                        issueKey,
                        step: 'processChanges',
                        recordCount: changeRequests.length,
                        attempt: (event.retryContext?.retryCount || 0) + 1,
                        errorMessage: processError.message
                    }
                });
            }
            
            // Otro tipo de error
            throw processError;
        }
        
        // PASO 7: Agregar comentario de éxito
        console.log('\n💬 PASO 7: Agregando comentario de éxito...\n');
        
        const successMessage = formatSuccessMessage(
            excelFile.filename, 
            changeRequests.length, 
            result
        );
        await addComment(issueKey, successMessage);
        
        // PASO 8: Transicionar ticket
        console.log('\n🔄 PASO 8: Transicionando ticket...\n');
        await transitionIssue(issueKey); // ✅ Usar issueKey directamente
        
        console.log('='.repeat(80));
        console.log('✅ ASYNC CONSUMER COMPLETADO EXITOSAMENTE');
        console.log('='.repeat(80));
        
        return {
            success: true,
            processedRecords: changeRequests.length,
            result: result,
            timestamp: new Date().toISOString()
        };
        
    } catch (error) {
        console.log('='.repeat(80));
        console.error('❌ ERROR EN ASYNC CONSUMER');
        console.error('Error:', error.message);
        console.error('Stack:', error.stack);
        console.log('='.repeat(80));
        
        const errorMessage = formatErrorMessage(error, event.retryContext);
        await addComment(issueKey, errorMessage);
        
        // Verificar si quedan reintentos disponibles
        const retryCount = event.retryContext?.retryCount || 0;
        const maxRetries = 1;
        
        if (retryCount < maxRetries) {
            console.log(`🔄 Solicitando reintento (${retryCount + 1}/${maxRetries})...`);
            
            // Calcular backoff exponencial: 30s, 60s, 120s, max 300s
            const backoffSeconds = Math.min(30 * Math.pow(2, retryCount), 300);
            
            return new InvocationError({
                retryAfter: backoffSeconds,
                retryReason: InvocationErrorCode.FUNCTION_RETRY_REQUEST,
                retryData: {
                    issueKey,
                    errorMessage: error.message,
                    attempt: retryCount + 1
                }
            });
        }
        
        console.log('❌ Máximo de reintentos alcanzado');
        
        return {
            success: false,
            error: error.message,
            retryCount: retryCount,
            timestamp: new Date().toISOString()
        };
    }
}

async function transitionIssue(issueKey) {
    try {
        console.log('🔄 Ejecutando transición automática...');
        
        const response = await api
            .asApp()
            .requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
                method: 'POST',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    transition: {
                        id: '5'
                    }
                })
            });
        
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Error ejecutando transición: ${response.status} - ${errorText}`);
        }
        
        console.log(`✅ Ticket ${issueKey} transicionado exitosamente`);
        
    } catch (error) {
        console.error('⚠️ Error transicionando ticket:', error.message);
        console.error('El procesamiento fue exitoso pero el ticket no se pudo transicionar.');
    }
}

/**
 * Formatea el mensaje de éxito con el resultado de SnapLogic
 */
function formatSuccessMessage(filename, recordCount, result) {
    let message = `✅ *Cambios de Rol Procesados Exitosamente*\n\n`;
    message += `📄 Archivo: ${filename}\n`;
    message += `📊 Total de registros procesados: ${recordCount}\n`;
    message += `⏰ Timestamp: ${new Date().toISOString()}\n\n`;
    
    if (result) {
        message += `*Respuesta de SnapLogic:*\n`;
        message += `\`\`\`json\n${JSON.stringify(result, null, 2)}\n\`\`\`\n\n`;
    }
    
    message += `Los cambios de rol han sido enviados y procesados correctamente en el sistema.`;
    
    return message;
}

/**
 * Formatea el mensaje de error
 */
function formatErrorMessage(error, retryContext) {
    let message = `❌ *Error procesando cambios de rol*\n\n`;
    message += `Error: ${error.message}\n\n`;
    
    if (retryContext) {
        message += `Intentos realizados: ${retryContext.retryCount || 0}\n`;
        message += `Razón del reintento: ${retryContext.retryReason || 'N/A'}\n\n`;
    }
    
    message += `Por favor verifica:\n`;
    message += `- El archivo Excel esté correctamente formateado\n`;
    message += `- Todas las columnas requeridas estén presentes\n`;
    message += `- Los datos sean válidos\n`;
    message += `- La conectividad con SnapLogic\n`;
    
    return message;
}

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
        console.error('❌ Error agregando comentario:', error.message);
        console.error('Stack:', error.stack);
    }
}