import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards } from '@nestjs/common';
import { HistorialesMedicosService } from './historiales_medicos.service';
import { CreateHistorialesMedicoDto } from './dto/create-historiales_medico.dto';
import { UpdateHistorialesMedicoDto } from './dto/update-historiales_medico.dto';
import { RolesGuard } from 'src/auth/roles.guard';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { Role } from 'src/auth/enums/role.enum';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';

import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';

@ApiTags('Historiales Médicos')
@ApiBearerAuth()
@Controller('historiales-medicos')
export class HistorialesMedicosController {
  constructor(private readonly historialesMedicosService: HistorialesMedicosService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO)
  @ApiOperation({ summary: 'Crear un nuevo historial médico' })
  @ApiBody({ type: CreateHistorialesMedicoDto })
  @ApiResponse({ status: 201, description: 'Historial médico creado correctamente.' })
  @ApiResponse({ status: 400, description: 'Datos inválidos.' })
  @ApiResponse({ status: 401, description: 'No autorizado.' })
  create(@Body() createHistorialesMedicoDto: CreateHistorialesMedicoDto, @CurrentUser() user: any) {
    return this.historialesMedicosService.create(createHistorialesMedicoDto, user.empresaId);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Obtener todos los historiales médicos' })
  @ApiResponse({ status: 200, description: 'Lista de historiales médicos.' })
  @ApiResponse({ status: 401, description: 'No autorizado.' })
  findAll(@CurrentUser() user: any) {
    return this.historialesMedicosService.findAll(user.empresaId);
  }

  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Obtener historial médico por ID' })
  @ApiParam({ name: 'id', description: 'ID del historial médico', example: 'hist123' })
  @ApiResponse({ status: 200, description: 'Historial médico encontrado.' })
  @ApiResponse({ status: 404, description: 'Historial médico no encontrado.' })
  @ApiResponse({ status: 401, description: 'No autorizado.' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.historialesMedicosService.findOne(id, user.empresaId);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO)
  @ApiOperation({ summary: 'Actualizar historial médico por ID' })
  @ApiParam({ name: 'id', description: 'ID del historial médico a actualizar', example: 'hist123' })
  @ApiBody({ type: UpdateHistorialesMedicoDto })
  @ApiResponse({ status: 200, description: 'Historial médico actualizado correctamente.' })
  @ApiResponse({ status: 400, description: 'Datos inválidos.' })
  @ApiResponse({ status: 404, description: 'Historial médico no encontrado.' })
  @ApiResponse({ status: 401, description: 'No autorizado.' })
  update(@Param('id') id: string, @Body() updateHistorialesMedicoDto: UpdateHistorialesMedicoDto, @CurrentUser() user: any) {
    return this.historialesMedicosService.update(id, updateHistorialesMedicoDto, user.empresaId);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO)
  @ApiOperation({ summary: 'Eliminar historial médico por ID' })
  @ApiParam({ name: 'id', description: 'ID del historial médico a eliminar', example: 'hist123' })
  @ApiResponse({ status: 200, description: 'Historial médico eliminado correctamente.' })
  @ApiResponse({ status: 404, description: 'Historial médico no encontrado.' })
  @ApiResponse({ status: 401, description: 'No autorizado.' })
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.historialesMedicosService.remove(id, user.empresaId);
  }

  @Get('mascota/:id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Obtener historiales médicos por ID de mascota' })
  @ApiParam({ name: 'id', description: 'ID de la mascota', example: 'masc123' })
  @ApiResponse({ status: 200, description: 'Lista de historiales médicos para la mascota.' })
  @ApiResponse({ status: 404, description: 'Mascota no encontrada o sin historiales médicos.' })
  findByMascotaId(@Param('id') mascotaId: string, @CurrentUser() user: any) {
    return this.historialesMedicosService.FindByMascotaId(mascotaId, user);
  }
}
