import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards } from '@nestjs/common';
import { RecordatoriosService } from './recordatorios.service';
import { CreateRecordatorioDto } from './dto/create-recordatorio.dto';
import { UpdateRecordatorioDto } from './dto/update-recordatorio.dto';
import { ApiTags, ApiOperation, ApiResponse, ApiBody, ApiParam } from '@nestjs/swagger';
import { RolesGuard } from 'src/auth/roles.guard';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { Role } from 'src/auth/enums/role.enum';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';

@ApiTags('Recordatorios')
@Controller('recordatorios')
export class RecordatoriosController {
  constructor(private readonly recordatoriosService: RecordatoriosService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Crear un nuevo recordatorio' })
  @ApiBody({
    description: 'Datos para crear un recordatorio',
    examples: {
      ejemplo: {
        summary: 'Recordatorio de vacuna',
        value: {
          tipo: 'vacuna',
          titulo: 'Vacunación anual',
          descripcion: 'Vacuna contra la rabia',
          fecha_programada: '2023-10-01',
          completado: false,
          id_mascota: { id_mascota: 'mascota123' }
        }
      }
    }
  })
  @ApiResponse({ status: 201, description: 'Recordatorio creado correctamente.' })
  @ApiResponse({ status: 400, description: 'Datos inválidos.' })
  create(@Body() createRecordatorioDto: CreateRecordatorioDto, @CurrentUser() user: any) {
    return this.recordatoriosService.create(createRecordatorioDto, user.empresaId);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Obtener todos los recordatorios' })
  @ApiResponse({ status: 200, description: 'Listado de recordatorios.' })
  findAll(@CurrentUser() user: any) {
    return this.recordatoriosService.findAll(user.empresaId);
  }

  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Obtener un recordatorio por ID' })
  @ApiParam({ name: 'id', description: 'ID del recordatorio', example: 'recor123' })
  @ApiResponse({ status: 200, description: 'Recordatorio encontrado.' })
  @ApiResponse({ status: 404, description: 'Recordatorio no encontrado.' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.recordatoriosService.findOne(id, user.empresaId);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Actualizar un recordatorio por ID' })
  @ApiParam({ name: 'id', description: 'ID del recordatorio a actualizar', example: 'recor123' })
  @ApiBody({
    description: 'Datos para actualizar un recordatorio',
    examples: {
      ejemplo: {
        summary: 'Actualizar recordatorio',
        value: {
          tipo: 'medicamento',
          titulo: 'Tratamiento antibiótico',
          descripcion: 'Antibiótico para infección',
          fecha_programada: '2023-11-15',
          completado: true,
          id_mascota: { id_mascota: 'mascota123' }
        }
      }
    }
  })
  @ApiResponse({ status: 200, description: 'Recordatorio actualizado correctamente.' })
  @ApiResponse({ status: 404, description: 'Recordatorio no encontrado.' })
  update(@Param('id') id: string, @Body() updateRecordatorioDto: UpdateRecordatorioDto, @CurrentUser() user: any) {
    return this.recordatoriosService.update(id, updateRecordatorioDto, user.empresaId);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Eliminar un recordatorio por ID' })
  @ApiParam({ name: 'id', description: 'ID del recordatorio a eliminar', example: 'recor123' })
  @ApiResponse({ status: 200, description: 'Recordatorio eliminado correctamente.' })
  @ApiResponse({ status: 404, description: 'Recordatorio no encontrado.' })
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.recordatoriosService.remove(id, user.empresaId);
  }

  @Get('mascota/:id_mascota')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Obtener recordatorios por ID de mascota' })
  @ApiParam({ name: 'id_mascota', description: 'ID de la mascota', example: 'mascota123' })
  @ApiResponse({ status: 200, description: 'Listado de recordatorios para la mascota.' })
  @ApiResponse({ status: 404, description: 'Mascota no encontrada o sin recordatorios.' })
  findByMascota(@Param('id_mascota') id_mascota: string, @CurrentUser() user: any) {
    return this.recordatoriosService.findByMascotaId(id_mascota, user);
  }
}
